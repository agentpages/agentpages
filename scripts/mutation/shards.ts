import { readFileSync, statSync } from "node:fs";
import type { Outcome, Run } from "./memory.ts";
import { fileOf } from "./order.ts";
import { inputsOf, type Scope } from "./scope.ts";

export interface Shard {
  ms: number;
  sources: string[];
}

/** How long one shard should take on the clock, well inside the job's limit. */
const SHARD_WALL_MS = 18 * 60_000;

/** What a run took on the clock for each millisecond its mutants' tests took, when no run of 20 minutes of tests is remembered. Measured on #55: 2 to 3 mutants at a time, not 8. */
const WALL_PER_MS = 0.45;

const LARGE_RUN_MS = 20 * 60_000;

/** GitHub runs 20 jobs of the account at once. Past that, shards wait for each other; other workflows use the rest. */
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

/** Whether a run since a base keeps this outcome because its source and the tests that noticed it are as they were. */
const isAsThen = ({ source, noticedBy, inputs }: Outcome): boolean => noticedBy !== undefined && inputs === inputsOf({ source, test: fileOf(noticedBy) });

/** What the mutants of a source that the scope tests are expected to take: a share of the source as large as its changed lines, and those a changed test noticed, less those it keeps as they were. */
const costOf = (scope: Scope, { source, its }: { source: string; its: Outcome[] }): number => {
  if (!scope.since) return FILE_MS + measured(source, its);
  const open = its.filter((outcome) => !isAsThen(outcome));
  const ofTouched = sumOf(open.filter((outcome) => isTouched(scope.tests, outcome)));
  const share = changedShare(scope.lines[source] ?? [], source);
  return FILE_MS + (its.length > 0 ? sumOf(open) : measured(source, its)) * share + ofTouched;
};

/** What a run takes on the clock for each millisecond of tests, as the large runs that memory holds measured it. */
const wallPerMs = (runs: Run[]): number => {
  const large = runs.filter(({ ms }) => ms >= LARGE_RUN_MS);
  return large.length === 0 ? WALL_PER_MS : large.reduce((sum, { wallMs }) => sum + wallMs, 0) / large.reduce((sum, { ms }) => sum + ms, 0);
};

const lightest = (shards: Shard[]): Shard => shards.reduce((least, shard) => (shard.ms < least.ms ? shard : least));

const bySource = (outcomes: Outcome[]): Map<string, Outcome[]> => {
  const sources = new Map<string, Outcome[]>();
  outcomes.forEach((outcome) => {
    sources.set(outcome.source, [...(sources.get(outcome.source) ?? []), outcome]);
  });
  return sources;
};

const distribute = (groups: Shard[], count: number): Shard[] => {
  const shards = Array.from({ length: Math.min(groups.length, count) }, (): Shard => ({ ms: 0, sources: [] }));
  for (const group of groups.toSorted((a, b) => b.ms - a.ms)) {
    const shard = lightest(shards);
    shard.ms += group.ms;
    shard.sources.push(...group.sources);
  }
  return shards;
};

const totalMs = (groups: Shard[]): number => groups.reduce((sum, { ms }) => sum + ms, 0);

/** Keep a package together until it needs several shards. When packages compete for slots, balance individual sources by cost. */
export const shardsOf = (scope: Scope, { chosen, outcomes, runs }: { chosen: string[]; outcomes: Outcome[]; runs: Run[] }): Shard[] => {
  const known = bySource(outcomes);
  const ratio = wallPerMs(runs);
  const packages = new Map<string, Shard[]>();
  for (const source of chosen) {
    const name = source.split("/")[1] ?? source;
    const ms = ratio * costOf(scope, { source, its: known.get(source) ?? [] });
    packages.set(name, [...(packages.get(name) ?? []), { sources: [source], ms }]);
  }
  const groups = [...packages.values()];
  const sources = groups.flat();
  const target = Math.max(SHARD_WALL_MS, totalMs(sources) / MAX_SHARDS);
  const batches = groups.flatMap((group) => distribute(group, Math.ceil(totalMs(group) / target)));
  return batches.length < MAX_SHARDS ? batches : distribute(sources, MAX_SHARDS);
};
