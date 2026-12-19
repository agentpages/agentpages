import { readFileSync, statSync } from "node:fs";
import type { Outcome } from "./memory.ts";
import { fileOf } from "./order.ts";
import type { Scope } from "./scope.ts";

export interface Shard {
  ms: number;
  sources: string[];
}

/** How long the tests of the mutants of one shard take, over the eight processes of a machine: about as long as the run without a mutant that each shard starts with. */
const SHARD_MS = 8 * 300_000;

/** GitHub runs 20 jobs of the account at once. Past that, shards wait for each other; quick, browser and a second run keep the rest. */
export const MAX_SHARDS = 16;

/** The mean of a full run on main in December 2026, for a source that no run has measured. */
const MS_PER_BYTE = 95;

/** What a source costs a shard besides its mutants: Stryker reads and instruments it, and the run without a mutant covers it. */
const FILE_MS = 2000;

const sumOf = (outcomes: Outcome[]): number => outcomes.reduce((sum, { ms }) => sum + ms, 0);

const measured = (source: string, its: Outcome[]): number => (its.length > 0 ? sumOf(its) : statSync(source).size * MS_PER_BYTE);

const changedShare = (lines: [number, number][], source: string): number => {
  const changed = lines.reduce((sum, [from, to]) => sum + to - from + 1, 0);
  return Math.min(1, changed / readFileSync(source, "utf8").split("\n").length);
};

const isTouched = (tests: string[], { noticedBy }: Outcome): boolean => noticedBy !== undefined && tests.includes(fileOf(noticedBy));

/** What the mutants of a source that the scope tests are expected to take: a share of the source as large as its changed lines, and those a changed test noticed. */
const costOf = (scope: Scope, { source, its }: { source: string; its: Outcome[] }): number => {
  if (!scope.since) return FILE_MS + measured(source, its);
  const ofTouched = sumOf(its.filter((outcome) => isTouched(scope.tests, outcome)));
  return FILE_MS + measured(source, its) * changedShare(scope.lines[source] ?? [], source) + ofTouched;
};

const lightest = (shards: Shard[]): Shard => shards.reduce((least, shard) => (shard.ms < least.ms ? shard : least));

const bySource = (outcomes: Outcome[]): Map<string, Outcome[]> => {
  const sources = new Map<string, Outcome[]>();
  outcomes.forEach((outcome) => {
    sources.set(outcome.source, [...(sources.get(outcome.source) ?? []), outcome]);
  });
  return sources;
};

/** Shares the chosen sources out over as few shards as take about SHARD_MS each, the costliest first, each to the shard with the least so far. */
export const shardsOf = (scope: Scope, { chosen, outcomes }: { chosen: string[]; outcomes: Outcome[] }): Shard[] => {
  const known = bySource(outcomes);
  const costs = chosen.map((source) => ({ source, ms: costOf(scope, { source, its: known.get(source) ?? [] }) })).toSorted((a, b) => b.ms - a.ms);
  const total = costs.reduce((sum, { ms }) => sum + ms, 0);
  const shards = Array.from({ length: Math.min(MAX_SHARDS, costs.length, Math.ceil(total / SHARD_MS)) }, (): Shard => ({ ms: 0, sources: [] }));
  costs.forEach(({ source, ms }) => {
    const shard = lightest(shards);
    shard.ms += ms;
    shard.sources.push(source);
  });
  return shards;
};
