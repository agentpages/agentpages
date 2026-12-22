import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Worker } from "node:worker_threads";
import { commonTokens, declareFactoryPlugin, type Injector, type PluginContext, PluginKind, tokens } from "@stryker-mutator/api/plugin";
import { type DryRunOptions, type DryRunResult, DryRunStatus, type ErrorMutantRunResult, type MutantRunOptions, type MutantRunResult, MutantRunStatus, type TestRunner } from "@stryker-mutator/api/test-runner";
import { strykerPlugins as vitestPlugins } from "@stryker-mutator/vitest-runner";
import { isPassed, learn, leaveUnfinished, mutantName, type Outcome, type Passed, remembered, TESTS } from "./memory.ts";
import { firstToNotice, UNREACHED } from "./notice.ts";
import { batchName, fileOf, isTimed, likeliestFirst, noticedBefore, notPassed, type Timed, timeOf } from "./order.ts";
import { inputsOf, isOnChangedLine, readScope, stillCovers } from "./scope.ts";

type VitestFactory = (typeof vitestPlugins)[number]["factory"];


const timedTests = (): Timed[] => {
  const tests: unknown = JSON.parse(readFileSync(TESTS, "utf8"));
  return Array.isArray(tests) ? tests.filter(isTimed) : [];
};

type Mutant = MutantRunOptions["activeMutant"];

type Decided = Outcome & { noticedBy: string };

/**
 * How much longer than without a mutant the tests of a file may keep the processor busy before they count as endless.
 * Time on the clock does not count, or a survivor on a slow machine would pass as endless. A test that waits forever fails by its own timeout.
 */
const SLACK = 1.5;
const START_LIMIT_MS = 30_000;

/** The most memory a test file may hold with a mutant before it counts as endless. Eight run at once on a machine of CI, which has 16 GB. Without a mutant none holds 600 MB. */
const MOST_MEMORY_BYTES = 1_500_000_000;

const busySince = (before: NodeJS.CpuUsage): number => {
  const { user, system } = process.cpuUsage(before);
  return (user + system) / 1000;
};

const textOf = ({ fileName, location: { start, end } }: Mutant): string => {
  const lines = readFileSync(fileName, "utf8").split("\n").slice(start.line, end.line + 1);
  return lines.map((line, at) => line.slice(at === 0 ? start.column : 0, at === lines.length - 1 ? end.column : undefined)).join("\n");
};

const nameOf = (mutant: Mutant): string => mutantName(mutant.mutatorName, mutant.replacement, textOf(mutant));

const linesOf = ({ location: { start, end } }: Mutant): [number, number] => [start.line + 1, end.line + 1];

/** When a run stops testing mutants, so that its job ends in time to remember what it decided. */
const DEADLINE = Number(process.env.MUTATION_DEADLINE ?? Infinity);

const RUN = process.env.MUTATION_RUN ?? "";

const resultOf = (noticedBy: string): MutantRunResult =>
  noticedBy.endsWith("#") ? { status: MutantRunStatus.Timeout, reason: "As before" } : { status: MutantRunStatus.Killed, killedBy: [noticedBy], failureMessage: "As before", nrOfTests: 0 };

/** The threads that run test files. A thread that a mutant keeps busy forever listens to nobody, so it is ended from here. */
const threads = new Set<Worker>();
process.on("worker", (thread) => {
  threads.add(thread);
  thread.once("exit", () => {
    threads.delete(thread);
  });
});

/** Vitest did not run the file, which says nothing of the mutant. Stryker starts a runner anew that throws, and tests the mutant again. */
const isOfPool = (result: MutantRunResult): result is ErrorMutantRunResult => result.status === MutantRunStatus.Error && result.errorMessage.includes("[vitest-pool]");

/** What a thread holds, in its heap and outside it. It answers while it is busy, and one that has ended holds nothing. */
const heldBy = (thread: Worker): Promise<number> =>
  thread.getHeapStatistics().then(
    ({ used_heap_size: heap, external_memory: outside }) => heap + outside,
    () => 0,
  );

/** Runs the tests of a mutant one file at a time, the likeliest to notice it first, and stops at the first that does. */
class LikeliestTestFirst implements TestRunner {
  readonly #vitest: TestRunner;
  readonly #outcomes = remembered();
  readonly #scope = readScope();
  readonly #inputs = new Map<string, string>();
  #tests: Timed[] = [];

  constructor(vitestRunner: TestRunner) {
    this.#vitest = vitestRunner;
  }

  capabilities() {
    return this.#vitest.capabilities();
  }

  async init() {
    await this.#vitest.init?.();
  }

  async dispose() {
    await this.#vitest.dispose?.();
  }

  async dryRun(options: DryRunOptions): Promise<DryRunResult> {
    const result = await this.#vitest.dryRun(options);
    if (result.status === DryRunStatus.Complete) writeFileSync(TESTS, JSON.stringify(result.tests.map(({ id, timeSpentMs }) => ({ id, timeSpentMs }))));
    return result;
  }

  async mutantRun(options: MutantRunOptions): Promise<MutantRunResult> {
    if (this.#tests.length === 0) this.#tests = timedTests();
    const source = path.relative(process.cwd(), options.sandboxFileName);
    const mutant = nameOf(options.activeMutant);
    const before = this.#asBefore(options, { source, mutant });
    if (before !== undefined) {
      learn(before);
      return resultOf(before.noticedBy);
    }
    const passed = this.#stillPassed(options, { source, mutant });
    passed.forEach(learn);
    const batches = notPassed(this.#batches(options, { source, mutant }), new Set(passed.map(({ passed: name }) => name)));
    const started = performance.now();
    const trial = { run: (batch: Timed[]) => this.#runAndLearnPassed(options, { source, mutant, batch }), isOver: () => Date.now() > DEADLINE };
    const { result, noticedBy } = await firstToNotice(batches, trial);
    if (result === UNREACHED) {
      leaveUnfinished();
      return result;
    }
    const noticed = noticedBy === undefined ? {} : { noticedBy, inputs: this.#inputsOf(options, noticedBy) };
    const outcome: Outcome = { source, mutant, ms: Math.round(performance.now() - started), run: RUN, ...noticed };
    learn(outcome);
    this.#outcomes.push(outcome);
    return result;
  }

  /**
   * The outcome a mutant keeps in a run since a base, when every test that noticed it before still covers it, and either
   * its source and those tests are as they were then, or it is off the changed lines and those tests did not change.
   */
  #asBefore(options: MutantRunOptions, { source, mutant }: Pick<Outcome, "source" | "mutant">): Decided | undefined {
    if (!this.#scope.since) return undefined;
    const covering = new Set(options.testFilter ?? this.#tests.map(({ id }) => id));
    const isOff = !isOnChangedLine(this.#scope, { source, lines: linesOf(options.activeMutant) });
    const before = this.#outcomes.filter((outcome) => outcome.source === source && outcome.mutant === mutant && !isPassed(outcome));
    const decided = before.filter((outcome): outcome is Decided => outcome.noticedBy !== undefined && this.#stillDecides(options, { noticedBy: outcome.noticedBy, inputs: outcome.inputs, covering, isOff }));
    return decided.length === before.length ? decided[0] : undefined;
  }

  #stillDecides(options: MutantRunOptions, { noticedBy, inputs, covering, isOff }: { noticedBy: string; inputs: string | undefined; covering: Set<string>; isOff: boolean }): boolean {
    const scope = this.#scope;
    const asThen = inputs !== undefined && inputs === this.#inputsOf(options, noticedBy);
    const untouched = isOff && scope.since && !scope.tests.includes(fileOf(noticedBy));
    return (asThen || untouched) && stillCovers({ noticedBy, covering });
  }

  #inputsOf({ activeMutant }: MutantRunOptions, noticedBy: string): string {
    const key = `${activeMutant.fileName}\n${fileOf(noticedBy)}`;
    const inputs = this.#inputs.get(key) ?? inputsOf({ source: activeMutant.fileName, test: fileOf(noticedBy) });
    this.#inputs.set(key, inputs);
    return inputs;
  }

  #batches({ testFilter }: MutantRunOptions, { source, mutant }: Pick<Outcome, "source" | "mutant">): Timed[][] {
    const wanted = new Set(testFilter);
    const tests = testFilter === undefined ? this.#tests : this.#tests.filter(({ id }) => wanted.has(id));
    const here = this.#outcomes.filter((outcome) => outcome.source === source);
    return [...noticedBefore(tests, here.filter((outcome) => outcome.mutant === mutant)), ...likeliestFirst(tests, here)];
  }

  /** The batches a mutant passed in a run that stopped before deciding it, whose source and tests are as they were then. */
  #stillPassed(options: MutantRunOptions, { source, mutant }: Pick<Outcome, "source" | "mutant">): Passed[] {
    const passed = this.#outcomes.filter(isPassed).filter((outcome) => outcome.source === source && outcome.mutant === mutant);
    return passed.filter(({ passed: name, inputs }) => inputs === this.#inputsOf(options, name));
  }

  async #runAndLearnPassed(options: MutantRunOptions, { source, mutant, batch }: Pick<Outcome, "source" | "mutant"> & { batch: Timed[] }): Promise<MutantRunResult> {
    const started = performance.now();
    const result = await this.#runUnlessEndless(options, batch);
    const passed = batchName(batch);
    if (result.status === MutantRunStatus.Survived) learn({ source, mutant, ms: Math.round(performance.now() - started), run: RUN, passed, inputs: this.#inputsOf(options, passed) });
    return result;
  }

  async #runUnlessEndless(options: MutantRunOptions, batch: Timed[]): Promise<MutantRunResult> {
    const endless = new AbortController();
    const before = process.cpuUsage();
    const isLate = (): boolean => busySince(before) >= SLACK * timeOf(batch) + START_LIMIT_MS;
    const endIfEndless = async (thread: Worker): Promise<void> => {
      if (!isLate() && (await heldBy(thread)) <= MOST_MEMORY_BYTES) return;
      endless.abort();
      await thread.terminate();
    };
    const watch = setInterval(() => {
      threads.forEach((thread) => void endIfEndless(thread));
    }, 250);
    try {
      const result = await this.#vitest.mutantRun({ ...options, testFilter: batch.map(({ id }) => id) });
      if (endless.signal.aborted) return { status: MutantRunStatus.Timeout };
      if (isOfPool(result)) throw new Error(result.errorMessage);
      return result;
    } finally {
      clearInterval(watch);
    }
  }
}

const likeliestTestFirst = (factory: VitestFactory) => {
  const create = (injector: Injector<PluginContext>): TestRunner => new LikeliestTestFirst(injector.injectFunction(factory));
  create.inject = tokens(commonTokens.injector);
  return declareFactoryPlugin(PluginKind.TestRunner, "likeliest-test-first", create);
};

export const strykerPlugins = vitestPlugins.map(({ factory }) => likeliestTestFirst(factory));
