import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { changedFiles, gitLines, trackedFiles, untracked } from "../shared.ts";
import { FOLDER, isPassed, type Outcome } from "./memory.ts";
import { fileOf } from "./order.ts";
import { mutatedSources } from "./sources.ts";

/** The first and last line of a stretch, counted from 1. */
type Lines = [number, number];

/**
 * Which mutants a run tests. Since a base, a mutant is tested on a line the branch changed, or when the test file that noticed it before changed or reaches a file that changed.
 * Any other one keeps what it was found to be, as long as that test still covers it.
 */
export type Scope = { since: false } | { since: true; lines: Record<string, Lines[]>; tests: string[] };

/** Files every test depends on. A change to one tests every mutant again. */
const EVERYWHERE = new Set(["pnpm-lock.yaml", "vitest.config.ts", "stryker.config.json"]);

const WHOLE_FILE: Lines = [1, Number.MAX_SAFE_INTEGER];

const SCOPE = path.join(FOLDER, "scope.json");

const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/u;

/** The lines a hunk wrote. One that only took lines away marks the lines on both sides of where they were. */
const linesOf = (hunk: RegExpExecArray): Lines => {
  const [, start = "", count = "1"] = hunk;
  const first = Number(start);
  return count === "0" ? [first, first + 1] : [first, first + Number(count) - 1];
};

const changedLines = (base: string, source: string): Lines[] =>
  untracked().includes(source)
    ? [WHOLE_FILE]
    : gitLines("diff", "--unified=0", "--no-renames", "--merge-base", base, "--", source).flatMap((line) => {
        const hunk = HUNK.exec(line);
        return hunk === null ? [] : [linesOf(hunk)];
      });

const IMPORT = /(?:\bfrom|^import)\s+"(\.\.?\/[^"]+)"/gmu;

const importsOf = (file: string): string[] =>
  [...readFileSync(file, "utf8").matchAll(IMPORT)].map(([, target = ""]) => path.join(path.dirname(file), target));

/** Every file of the tests that a test file imports, itself included. */
const reachedFrom = (test: string): Set<string> => {
  const reached = new Set<string>();
  const visit = (file: string): void => {
    if (reached.has(file) || statSync(file, { throwIfNoEntry: false })?.isFile() !== true) return;
    reached.add(file);
    importsOf(file).forEach(visit);
  };
  visit(test);
  return reached;
};

/** Names the text of a source and every file of the tests that a test file reaches, as they are now. A test file that is gone reaches nothing. */
export const inputsOf = ({ source, test }: { source: string; test: string }): string =>
  createHash("sha256")
    .update(JSON.stringify([readFileSync(source, "utf8"), ...[...reachedFrom(test)].toSorted().map((file) => [file, readFileSync(file, "utf8")])]))
    .digest("base64url")
    .slice(0, 16);

const isTest = (file: string): boolean => file.endsWith(".test.ts");

/** The test files whose verdicts a change can alter, and whether one of the changes reaches past any of them. */
const touchedTests = (changed: Set<string>): { tests: string[]; everywhere: boolean } => {
  const reaches = new Map(trackedFiles("*.test.ts").map((test) => [test, reachedFrom(test)]));
  const reached = new Set([...reaches.values()].flatMap((files) => Array.from(files)));
  const strays = [...changed].filter((file) => file.startsWith("tests/") && existsSync(file) && !reached.has(file));
  const tests = [...reaches].filter(([, files]) => [...files].some((file) => changed.has(file))).map(([test]) => test);
  return { tests: [...new Set([...tests, ...[...changed].filter(isTest)])], everywhere: strays.length > 0 || [...changed].some((file) => EVERYWHERE.has(file)) };
};

/** What a run since a base tests. Without a base it tests every mutant. */
export const scopeSince = (base: string): Scope => {
  if (base === "") return { since: false };
  const changed = new Set(changedFiles(base, true));
  const { tests, everywhere } = touchedTests(changed);
  if (everywhere) return { since: false };
  const sources = mutatedSources().filter((source) => changed.has(source));
  return { since: true, lines: Object.fromEntries(sources.map((source) => [source, changedLines(base, source)])), tests };
};

const needsTest = (tests: string[], outcome: Outcome): boolean =>
  outcome.noticedBy === undefined ? !isPassed(outcome) : tests.includes(fileOf(outcome.noticedBy));

/** A changed test can catch an open mutant even if it never covered that source before. */
export const sourcesIn = (scope: Scope, { outcomes, open }: { outcomes: Outcome[]; open: string[] }): string[] => {
  if (!scope.since) return mutatedSources();
  const touched = new Set(Object.keys(scope.lines));
  if (scope.tests.length > 0) {
    for (const source of open) touched.add(source);
    for (const { source } of outcomes.filter((outcome) => needsTest(scope.tests, outcome))) touched.add(source);
  }
  return mutatedSources().filter((source) => touched.has(source));
};

/** Whether a mutant spanning these lines is on a line the scope tests again. */
export const isOnChangedLine = (scope: Scope, { source, lines: [first, last] }: { source: string; lines: Lines }): boolean =>
  !scope.since || (scope.lines[source] ?? []).some(([from, to]) => first <= to && from <= last);

/** Whether a test that noticed a mutant before still covers it. One known only by its file stands for every test of that file. */
export const stillCovers = ({ noticedBy, covering }: { noticedBy: string; covering: Set<string> }): boolean =>
  noticedBy.endsWith("#") ? [...covering].some((test) => fileOf(test) === fileOf(noticedBy)) : covering.has(noticedBy);

export const writeScope = (scope: Scope): void => {
  writeFileSync(SCOPE, JSON.stringify(scope));
};

const isScope = (value: unknown): value is Scope => typeof value === "object" && value !== null && "since" in value;

export const readScope = (): Scope => {
  const scope: unknown = JSON.parse(readFileSync(SCOPE, "utf8"));
  if (!isScope(scope)) throw new Error(`${SCOPE} holds no scope.`);
  return scope;
};
