import { createHash } from "node:crypto";
import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { stringList } from "../shared.ts";

/**
 * What the tests of one mutant took, and the test that noticed it. A test file that failed as a whole, or never ended, has no name after its `#`.
 * `inputs` names the source and the test files that noticed it as they were then; `run` is the run that tested it.
 * `at` is the line and column of the mutant, which tells apart mutants of one name.
 * An outcome with `passed` decides nothing: it names a batch of tests, by its file and its tests after the `#`, that ran on `commit` with a mutant not yet decided and did not notice it.
 */
export interface Outcome {
  source: string;
  mutant: string;
  ms: number;
  noticedBy?: string;
  inputs?: string;
  run?: string;
  at?: string;
  passed?: string;
  commit?: string;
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
export const LEARNED = path.join(FOLDER, "learned");
const OPEN = path.join(KNOWN, "open-sources.json");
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

const filesIn = (root: string, kind: string): string[] => {
  const folder = path.join(root, kind);
  mkdirSync(folder, { recursive: true });
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".jsonl"))
    .map((entry) => path.join(entry.parentPath, entry.name));
};

export const openSources = (): string[] => existsSync(OPEN) ? stringList(readFileSync(OPEN, "utf8")) : [];

export const saveProgress = (sources: string[], verified: string | undefined): void => {
  mkdirSync(KNOWN, { recursive: true });
  writeFileSync(OPEN, JSON.stringify(sources));
  if (verified !== undefined) writeFileSync(path.join(KNOWN, "verified.txt"), verified);
};

/** Every outcome that earlier runs left. */
export const remembered = (): Outcome[] => filesIn(KNOWN, "packages").flatMap(outcomesIn);

/** What earlier runs took on the clock. */
export const rememberedRuns = (): Run[] => filesIn(KNOWN, RUNS).flatMap((file) => linesIn(file).filter(isRun));

export const learnRun = (run: Run & { id: string }): void => {
  mkdirSync(path.join(LEARNED, RUNS), { recursive: true });
  writeFileSync(path.join(LEARNED, RUNS, `${run.id}.jsonl`), `${JSON.stringify({ wallMs: run.wallMs, ms: run.ms })}\n`);
};

const learnedFiles = (): string[] => filesIn(LEARNED, "packages");

export type Passed = Outcome & { passed: string; at: string; commit: string };

export const isPassed = (outcome: Outcome): outcome is Passed => outcome.passed !== undefined && outcome.at !== undefined && outcome.commit !== undefined;

/** Where a mutant was on a commit. */
export type Place = Pick<Passed, "source" | "mutant" | "at" | "commit">;

const placeOf = ({ source, mutant, at }: Pick<Outcome, "source" | "mutant" | "at">): string => JSON.stringify([source, mutant, at]);

/** The batches that the mutant at a place passed on a commit. A later commit may change what they notice, so they count only for the same one. */
export const passedOn = (outcomes: Outcome[], here: Place): Set<string> =>
  new Set(outcomes.filter(isPassed).filter((outcome) => placeOf(outcome) === placeOf(here) && outcome.commit === here.commit).map(({ passed }) => passed));

const onePerBatch = (outcomes: Outcome[]): Outcome[] => [...new Map(outcomes.map((outcome) => [isPassed(outcome) ? JSON.stringify([placeOf(outcome), outcome.commit, outcome.passed]) : outcome, outcome])).values()];

const withPassedTime = (decision: Outcome, passed: Passed[]): Outcome => ({ ...decision, ms: passed.filter((outcome) => placeOf(outcome) === placeOf(decision)).reduce((sum, { ms }) => sum + ms, decision.ms) });

/** Each batch a mutant passed once, and the batches of a decided mutant folded into its decision, which then took their time too. */
export const settled = (outcomes: Outcome[]): Outcome[] => {
  const unique = onePerBatch(outcomes);
  const passed = unique.filter(isPassed);
  const decided = new Set(unique.filter((outcome) => !isPassed(outcome)).map(placeOf));
  return unique.filter((outcome) => !isPassed(outcome) || !decided.has(placeOf(outcome))).map((outcome) => (isPassed(outcome) ? outcome : withPassedTime(outcome, passed)));
};

/** What a run that stopped early keeps as it was known: what it did not decide, and the batches passed by a mutant it did not decide. */
export const unreachedOf = (known: Outcome[], learned: Outcome[]): Outcome[] => {
  const decisions = learned.filter((outcome) => !isPassed(outcome));
  const names = new Set(decisions.map(({ mutant }) => mutant));
  const places = new Set(decisions.map(placeOf));
  return known.filter((outcome) => (isPassed(outcome) ? !places.has(placeOf(outcome)) : !names.has(outcome.mutant)));
};

const settle = (): void => {
  learnedFiles().forEach((file) => {
    writeFileSync(file, settled(outcomesIn(file)).map((outcome) => `${JSON.stringify(outcome)}\n`).join(""));
  });
};

/** What this run tested itself, as opposed to what it kept from before. */
export const testedIn = (run: string): Outcome[] => learnedFiles().flatMap(outcomesIn).filter((outcome) => outcome.run === run);

/** Marks the run as stopped before it tested every mutant. */
export const leaveUnfinished = (): void => {
  writeFileSync(UNFINISHED, "");
};

/** A run that stopped early learned only part of a source: what it did not reach stays as it was known. */
const keepUnreached = (): void => {
  learnedFiles().forEach((file) => {
    const known = path.join(KNOWN, path.relative(LEARNED, file));
    const unreached = existsSync(known) ? unreachedOf(outcomesIn(known), outcomesIn(file)) : [];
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
export const learning = (id: string, run: () => string[]): string[] => {
  rmSync(LEARNED, { recursive: true, force: true });
  rmSync(UNFINISHED, { force: true });
  mkdirSync(LEARNED, { recursive: true });
  const problems = run();
  const isUnfinished = existsSync(UNFINISHED);
  if (isUnfinished) {
    keepUnreached();
    mkdirSync(path.join(LEARNED, "unfinished"), { recursive: true });
    writeFileSync(path.join(LEARNED, "unfinished", id), "");
  }
  settle();
  for (const file of [...learnedFiles(), ...filesIn(LEARNED, RUNS)]) {
    cpSync(file, path.join(KNOWN, path.relative(LEARNED, file)));
  }
  return isUnfinished ? [...problems, "Unfinished: the time ran out. What this run decided is remembered, and the next run goes on from there."] : problems;
};

/** Names a mutant by its text and not by its place, so that it keeps its name when code around it moves. */
export const mutantName = (...texts: string[]): string => createHash("sha256").update(JSON.stringify(texts)).digest("base64url").slice(0, 16);
