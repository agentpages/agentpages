import { createHash } from "node:crypto";
import { appendFileSync, cpSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

/** What the tests of one mutant took, and the test that noticed it. A test file that failed as a whole, or never ended, has no name after its `#`. */
export interface Outcome {
  source: string;
  mutant: string;
  ms: number;
  noticedBy?: string;
}

export const FOLDER = path.resolve(import.meta.dirname, "../../reports/mutation");
const KNOWN = path.join(FOLDER, "known");
const LEARNED = path.join(FOLDER, "learned");

const isOutcome = (value: unknown): value is Outcome => typeof value === "object" && value !== null && "source" in value && "mutant" in value && "ms" in value;

const outcomesIn = (file: string): Outcome[] =>
  readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line): unknown => JSON.parse(line))
    .filter(isOutcome);

/** Every outcome that earlier runs left. It only says what to try first, so a wrong one costs time and hides nothing. */
export const remembered = (): Outcome[] => {
  mkdirSync(KNOWN, { recursive: true });
  return readdirSync(KNOWN, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .flatMap((entry) => outcomesIn(path.join(entry.parentPath, entry.name)));
};

export const learn = (outcome: Outcome): void => {
  const file = path.join(LEARNED, `${outcome.source}.jsonl`);
  mkdirSync(path.dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify(outcome)}\n`);
};

/** Runs something that learns, and remembers what it learned in place of what was known about the same sources. */
export const learning = <Result>(run: () => Result): Result => {
  rmSync(LEARNED, { recursive: true, force: true });
  mkdirSync(LEARNED, { recursive: true });
  const result = run();
  cpSync(LEARNED, KNOWN, { recursive: true });
  return result;
};

/** Names a mutant by its text and not by its place, so that it keeps its name when code around it moves. */
export const mutantName = (...texts: string[]): string => createHash("sha256").update(JSON.stringify(texts)).digest("base64url").slice(0, 16);
