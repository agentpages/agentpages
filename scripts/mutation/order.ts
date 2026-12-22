import { createHash } from "node:crypto";
import type { Outcome } from "./memory.ts";

export interface Timed {
  id: string;
  timeSpentMs: number;
}

export const isTimed = (value: unknown): value is Timed => typeof value === "object" && value !== null && "id" in value && "timeSpentMs" in value;

/** What starting a test file takes, next to its tests. */
const START_MS = 500;

export const fileOf = (test: string): string => test.slice(0, test.indexOf("#"));

const byFile = (tests: Timed[]): Map<string, Timed[]> => {
  const files = new Map<string, Timed[]>();
  tests.forEach((test) => {
    const file = fileOf(test.id);
    files.set(file, [...(files.get(file) ?? []), test]);
  });
  return files;
};

const noticedIn = (outcomes: Outcome[], file: string): number => outcomes.filter(({ noticedBy }) => noticedBy !== undefined && fileOf(noticedBy) === file).length;

export const timeOf = (tests: Timed[]): number => tests.reduce((sum, { timeSpentMs }) => sum + timeSpentMs, 0);

/** The files of tests that can notice a mutant: first those that notice much of its source file for what they cost. */
export const likeliestFirst = (tests: Timed[], outcomes: Outcome[]): Timed[][] =>
  [...byFile(tests)]
    .map(([file, its]) => ({ its, price: (START_MS + timeOf(its)) / (noticedIn(outcomes, file) + 1) }))
    .toSorted((a, b) => a.price - b.price)
    .map(({ its }) => its);

/** The tests that noticed this mutant before. One that is only known by its file stands for all tests of that file. */
export const noticedBefore = (tests: Timed[], outcomes: Outcome[]): Timed[][] => {
  const before = new Set(outcomes.flatMap(({ noticedBy }) => noticedBy ?? []));
  return [...before]
    .map((id) => {
      const exact = tests.filter((test) => test.id === id);
      return exact.length > 0 ? exact : tests.filter((test) => fileOf(test.id) === fileOf(id));
    })
    .filter((batch) => batch.length > 0);
};

/** Names a batch by its file and its tests, so that a later run knows the batch when the order of the batches changed. */
export const batchName = (batch: Timed[]): string => {
  const ids = batch.map(({ id }) => id).toSorted();
  return `${fileOf(String(ids[0]))}#${createHash("sha256").update(JSON.stringify(ids)).digest("base64url").slice(0, 16)}`;
};

/** The batches left of a mutant, once those it passed in a run that stopped before deciding it are left out. */
export const notPassed = (batches: Timed[][], passed: Set<string>): Timed[][] => batches.filter((batch) => !passed.has(batchName(batch)));
