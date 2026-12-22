import { createHash } from "node:crypto";
import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * What the tests of one mutant took, and the test that noticed it. A test file that failed as a whole, or never ended, has no name after its `#`.
 * `inputs` names the source and the test files that noticed it as they were then; `run` is the run that tested it.
 * An outcome with `passed` decides nothing: it names a batch of tests, by its file and its tests after the `#`, that ran with a mutant not yet decided and did not notice it.
 */
export interface Outcome {
  source: string;
  mutant: string;
  ms: number;
  noticedBy?: string;
  inputs?: string;
  run?: string;
  passed?: string;
}

/** How long one run of Stryker took on the clock, and what the tests of the mutants it tested took. */
export interface Run {
  wallMs: number;
  ms: number;
}

export const FOLDER = path.resolve(import.meta.dirname, "../../reports/mutation");

/** What each test took in the run without a mutant. Only one of Stryker's test runners does that run, and it leaves this file for the others and for the tests. */
export const TESTS = path.join(FOLDER, "tests.json");
const KNOWN = path.join(FOLDER, "known");
const LEARNED = path.join(FOLDER, "learned");
const RUNS = "runs";
const UNFINISHED = path.join(FOLDER, "unfinished");

const isOutcome = (value: unknown): value is Outcome => typeof value === "object" && value !== null && "source" in value && "mutant" in value && "ms" in value;

const isRun = (value: unknown): value is Run => typeof value === "object" && value !== null && "wallMs" in value && "ms" in value;

const linesIn = (file: string): unknown[] =>
  readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line): unknown => JSON.parse(line));

const outcomesIn = (file: string): Outcome[] => linesIn(file).filter(isOutcome);

const filesIn = (folder: string): string[] => {
  mkdirSync(folder, { recursive: true });
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));
};

const isOfRuns = (file: string): boolean => path.basename(path.dirname(file)) === RUNS;

/** Every outcome that earlier runs left. */
export const remembered = (): Outcome[] => filesIn(KNOWN).filter((file) => !isOfRuns(file)).flatMap(outcomesIn);

/** What earlier runs took on the clock. */
export const rememberedRuns = (): Run[] => filesIn(KNOWN).filter(isOfRuns).flatMap((file) => linesIn(file).filter(isRun));

export const learnRun = (run: Run & { id: string }): void => {
  mkdirSync(path.join(LEARNED, RUNS), { recursive: true });
  writeFileSync(path.join(LEARNED, RUNS, `${run.id}.jsonl`), `${JSON.stringify({ wallMs: run.wallMs, ms: run.ms })}\n`);
};

const learnedFiles = (): string[] => filesIn(LEARNED).filter((file) => !isOfRuns(file));

export type Passed = Outcome & { passed: string };

export const isPassed = (outcome: Outcome): outcome is Passed => outcome.passed !== undefined;

/** A decided mutant needs no record of the batches it passed: its decision took their time already. */
const withoutPassedOfDecided = (outcomes: Outcome[]): Outcome[] => {
  const decided = new Set(outcomes.filter((outcome) => !isPassed(outcome)).map(({ mutant }) => mutant));
  return outcomes.filter((outcome) => !isPassed(outcome) || !decided.has(outcome.mutant));
};

const forgetPassedOfDecided = (): void => {
  learnedFiles().forEach((file) => {
    writeFileSync(file, withoutPassedOfDecided(outcomesIn(file)).map((outcome) => `${JSON.stringify(outcome)}\n`).join(""));
  });
};

/** What this run tested itself, as opposed to what it kept from before. */
export const testedIn = (run: string): Outcome[] => learnedFiles().flatMap((file) => withoutPassedOfDecided(outcomesIn(file))).filter((outcome) => outcome.run === run);

/** Marks the run as stopped before it tested every mutant. */
export const leaveUnfinished = (): void => {
  writeFileSync(UNFINISHED, "");
};

/** A run that stopped early learned only part of a source: what it did not reach stays as it was known. */
const keepUnreached = (): void => {
  learnedFiles().forEach((file) => {
    const known = path.join(KNOWN, path.relative(LEARNED, file));
    const reached = new Set(outcomesIn(file).map(({ mutant }) => mutant));
    const unreached = existsSync(known) ? outcomesIn(known).filter(({ mutant }) => !reached.has(mutant)) : [];
    unreached.forEach((outcome) => {
      appendFileSync(file, `${JSON.stringify(outcome)}\n`);
    });
  });
};

export const learn = (outcome: Outcome): void => {
  const file = path.join(LEARNED, `${outcome.source}.jsonl`);
  mkdirSync(path.dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify(outcome)}\n`);
};

/** Runs something that learns, and remembers what it learned in place of what was known about the same sources. It fails if the run stopped early. */
export const learning = (run: () => string[]): string[] => {
  rmSync(LEARNED, { recursive: true, force: true });
  rmSync(UNFINISHED, { force: true });
  mkdirSync(LEARNED, { recursive: true });
  const problems = run();
  const isUnfinished = existsSync(UNFINISHED);
  if (isUnfinished) keepUnreached();
  forgetPassedOfDecided();
  cpSync(LEARNED, KNOWN, { recursive: true });
  return isUnfinished ? [...problems, "Unfinished: the time ran out. What this run decided is remembered, and the next run goes on from there."] : problems;
};

/** Names a mutant by its text and not by its place, so that it keeps its name when code around it moves. */
export const mutantName = (...texts: string[]): string => createHash("sha256").update(JSON.stringify(texts)).digest("base64url").slice(0, 16);
