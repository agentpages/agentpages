import { expect, test } from "vitest";
import { type Scope, sourcesIn } from "../scripts/mutation/scope.ts";
import { MAX_SHARDS, shardsOf } from "../scripts/mutation/shards.ts";
import { mutatedSources } from "../scripts/mutation/sources.ts";
import { trackedFiles } from "../scripts/shared.ts";

const EVERY_TEST = trackedFiles("*.test.ts");

const sinceBase = (lines: Record<string, [number, number][]>): Scope => ({ since: true, lines, tests: EVERY_TEST });

test("a branch that changes every test, with nothing remembered, has no unchanged source to mutate", () => {
  expect(sourcesIn(sinceBase({}), [])).toStrictEqual([]);
});

test("a branch that changes every line, with nothing remembered, spreads its sources over the shards by size", () => {
  const sources = mutatedSources();
  const scope = sinceBase(Object.fromEntries(sources.map((source) => [source, [[1, Number.MAX_SAFE_INTEGER]]])));
  const shards = shardsOf(scope, { chosen: sourcesIn(scope, []), outcomes: [], runs: [] });
  const most = Math.max(...shards.map(({ ms }) => ms));
  const mean = shards.reduce((sum, { ms }) => sum + ms, 0) / shards.length;
  expect([shards.length > 1, shards.length <= MAX_SHARDS, most < 1.5 * mean]).toStrictEqual([true, true, true]);
  expect(shards.flatMap(({ sources: its }) => its).toSorted()).toStrictEqual(sources.toSorted());
});

test("sources expected to have no mutant to test still spread over the shards by count", () => {
  const sources = mutatedSources();
  const shards = shardsOf(sinceBase({}), { chosen: sources, outcomes: [], runs: [] });
  expect(Math.max(...shards.map(({ sources: its }) => its.length))).toBe(Math.ceil(sources.length / shards.length));
});

const planFor = (chosen: string[], ms: number): string[][] => {
  const outcomes = chosen.map((source) => ({ source, ms, mutant: "one" }));
  return shardsOf({ since: false }, { chosen, outcomes, runs: [] }).map(({ sources }) => sources);
};

test("a shard keeps the files of a small package together when a second package has the same cost", () => {
  const one = ["packages/a/src/a.ts", "packages/a/src/b.ts"];
  const two = ["packages/b/src/a.ts", "packages/b/src/b.ts"];
  expect(planFor([...one, ...two], 900_000)).toStrictEqual([one, two]);
});

test("a large package splits across shards within the job limit", () => {
  const files = Array.from({ length: MAX_SHARDS * 2 }, (_, index) => `packages/large/src/${index}.ts`);
  const shards = planFor(files, 3_000_000);
  expect(shards).toHaveLength(MAX_SHARDS);
  expect(shards.flat().toSorted()).toStrictEqual(files.toSorted());
});
