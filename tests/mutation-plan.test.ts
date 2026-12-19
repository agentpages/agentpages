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
