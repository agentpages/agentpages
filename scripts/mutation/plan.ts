import { readFileSync, statSync } from "node:fs";
import { type Outcome, remembered } from "./memory.ts";
import { fileOf } from "./order.ts";
import { type Scope, scopeSince, sourcesIn } from "./scope.ts";

interface Shard {
  ms: number;
  sources: string[];
}

/** How long the tests of the mutants of one shard take, over the eight processes of a machine: about as long as the run without a mutant that each shard starts with. */
const SHARD_MS = 8 * 300_000;

/** The measured mean, for a source that no run has measured. */
const MS_PER_BYTE = 5;

/** GitHub runs 20 jobs of the account at once. Past that, shards wait for each other; quick, browser and a second run keep the rest. */
const MAX_SHARDS = 16;

const scope = scopeSince(process.env.MUTATION_BASE ?? "");
const outcomes = remembered();
const sources = sourcesIn(scope, outcomes);

const measured = (source: string): number => {
  const its = outcomes.filter((outcome) => outcome.source === source);
  return its.length > 0 ? its.reduce((sum, { ms }) => sum + ms, 0) : statSync(source).size * MS_PER_BYTE;
};

const changedShare = (lines: [number, number][], source: string): number => {
  const changed = lines.reduce((sum, [from, to]) => sum + to - from + 1, 0);
  return Math.min(1, changed / readFileSync(source, "utf8").split("\n").length);
};

const isTouched = (tests: string[], { noticedBy }: Outcome): boolean => noticedBy !== undefined && tests.includes(fileOf(noticedBy));

/** What the mutants of a source that the scope tests are expected to take: a share of the source as large as its changed lines, and those a changed test noticed. */
const costOf = (source: string): number => {
  if (!scope.since) return measured(source);
  const ofTouched = outcomes.filter((outcome) => outcome.source === source && isTouched(scope.tests, outcome)).reduce((sum, { ms }) => sum + ms, 0);
  return measured(source) * changedShare(scope.lines[source] ?? [], source) + ofTouched;
};

const shardsOf = (sorted: { source: string; ms: number }[], total: number): Shard[] => {
  const count = Math.min(MAX_SHARDS, sorted.length, Math.max(1, Math.ceil(total / SHARD_MS)));
  const shards = Array.from({ length: count }, (): Shard => ({ ms: 0, sources: [] }));
  sorted.forEach(({ source, ms }) => {
    const lightest = shards.reduce((least, shard) => (shard.ms < least.ms ? shard : least));
    lightest.ms += ms;
    lightest.sources.push(source);
  });
  return shards;
};

const plan = (chosen: string[], { since }: Scope): string[] => {
  const costs = chosen.map((source) => ({ source, ms: costOf(source) })).toSorted((a, b) => b.ms - a.ms);
  const shards = shardsOf(costs, costs.reduce((sum, { ms }) => sum + ms, 0));
  console.error(`${since ? "Since the base" : "Every mutant"}: ${chosen.length} sources, about ${shards.map(({ ms }) => Math.round(ms / 8 / 60_000)).join(", ")} minutes a shard.`);
  return shards.map(({ sources: list }) => list.join(" "));
};

console.log(JSON.stringify(sources.length === 0 ? [] : plan(sources, scope)));
