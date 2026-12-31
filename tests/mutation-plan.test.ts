import { expect, test } from "vitest";
import { testsReaching } from "../scripts/mutation/reach.ts";
import { type Scope, scopeSince, sourcesIn } from "../scripts/mutation/scope.ts";
import { MAX_SHARDS, shardsOf } from "../scripts/mutation/shards.ts";
import { mutatedSources } from "../scripts/mutation/sources.ts";
import { trackedFiles } from "../scripts/shared.ts";

const EVERY_TEST = trackedFiles("*.test.ts");

const empty = { outcomes: [], open: [] };

const sinceBase = (lines: Record<string, [number, number][]>): Scope => ({ since: true, lines, tests: EVERY_TEST });

test("a branch that changes every test, with nothing remembered, has no unchanged source to mutate", () => {
  expect(sourcesIn(sinceBase({}), empty)).toStrictEqual([]);
});

test("a new test retries survivors and open files without retrying passed batches or unrelated kills", () => {
  const source = "packages/sqlite/src/index.ts";
  const uncovered = "packages/host/src/index.ts";
  const survivor = { source, ms: 30, mutant: "a" };
  const passed = { ...survivor, source: "packages/client/src/index.ts", at: "1:2", commit: "abc", passed: "batch" };
  const killed = { ...survivor, source: "packages/server/src/index.ts", noticedBy: "old.test.ts#kills" };
  const known = { outcomes: [survivor, passed, killed], open: [uncovered] };
  const scope = { since: true, lines: {}, tests: ["tests/new.test.ts"] } satisfies Scope;
  expect(sourcesIn(scope, known)).toStrictEqual([uncovered, source]);
  expect(sourcesIn({ ...scope, tests: [] }, known)).toStrictEqual([]);
});

test("a branch that changes every line, with nothing remembered, spreads its sources over the shards by size", () => {
  const sources = mutatedSources();
  const scope = sinceBase(Object.fromEntries(sources.map((source) => [source, [[1, Number.MAX_SAFE_INTEGER]]])));
  const shards = shardsOf(scope, { chosen: sourcesIn(scope, empty), outcomes: [], runs: [] });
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
  const chosen = [...one, ...two];
  expect(planFor(chosen, 900_000)).toStrictEqual([one, two]);
});

test("two small incremental packages run separately even when they fit in one shard", () => {
  const chosen = ["packages/host/src/index.ts", "packages/sqlite/src/index.ts"];
  const shards = shardsOf(sinceBase({}), { chosen, outcomes: [], runs: [] });
  expect(shards.map(({ sources }) => sources)).toStrictEqual(chosen.map((source) => [source]));
});

test("seventeen equal packages of 20.7 minutes share sixteen slots without doubling one shard", () => {
  const chosen = Array.from({ length: 17 * 16 }, (_, index) => `packages/p${Math.floor(index / 16)}/src/${index}.ts`);
  const shards = planFor(chosen, 170_500);
  expect(shards).toHaveLength(16);
  expect(shards.map((shard) => shard.length)).toStrictEqual(Array.from({ length: 16 }, () => 17));
});

test("a large package splits across shards within the job limit", () => {
  const files = Array.from({ length: MAX_SHARDS * 2 }, (_, index) => `packages/large/src/${index}.ts`);
  const shards = planFor(files, 3_000_000);
  expect(shards).toHaveLength(MAX_SHARDS);
  expect(shards.flat().toSorted()).toStrictEqual(files.toSorted());
});

test("computing scope since HEAD skips directory paths matched as imports", () => {
  expect(scopeSince("HEAD").since).toBe(true);
});

test("a full run orders packages by test reach so most shards avoid the whole test suite", () => {
  const shards = shardsOf({ since: false }, { chosen: mutatedSources(), outcomes: [], runs: [] });
  const reaches = shards.map(({ sources }) => testsReaching(sources).length);
  expect(shards).toHaveLength(MAX_SHARDS);
  expect(reaches.filter((count) => count <= 250).length).toBeGreaterThanOrEqual(MAX_SHARDS / 2);
});
