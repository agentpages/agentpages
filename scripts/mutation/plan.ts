import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import { remembered } from "./memory.ts";
import { mutatedSources } from "./sources.ts";

interface Shard {
  ms: number;
  sources: string[];
}

/** How long the tests of the mutants of one shard take, over the eight processes of a machine. */
const SHARD_MS = 8 * 240_000;

/** The measured mean, for a source that no run has measured. */
const MS_PER_BYTE = 5;

/** Cap shards so huge PRs stay under 60m per shard without repeating dry runs across 100+ jobs. */
const MAX_SHARDS = 60;
const MAX_FILES_PER_SHARD = 3;

const changedSince = (base: string): Set<string> =>
  new Set(execFileSync("git", ["diff", "--name-only", "--merge-base", base, "HEAD"], { encoding: "utf8" }).split("\n"));

const base = process.env.MUTATION_BASE ?? "";
const changed = base === "" ? undefined : changedSince(base);
const sources = changed === undefined ? mutatedSources() : mutatedSources().filter((source) => changed.has(source));

if (sources.length === 0) {
  console.log("[]");
  process.exit(0);
}

const measured = new Map<string, number>();
remembered().forEach(({ source, ms }) => {
  measured.set(source, (measured.get(source) ?? 0) + ms);
});

const costOf = (source: string): number => measured.get(source) ?? statSync(source).size * MS_PER_BYTE;

const costs = sources
  .map((source) => ({ source, ms: costOf(source) }))
  .toSorted((a, b) => b.ms - a.ms);

const total = costs.reduce((sum, { ms }) => sum + ms, 0);
const count = Math.min(MAX_SHARDS, sources.length, Math.max(1, Math.ceil(total / SHARD_MS), Math.ceil(sources.length / MAX_FILES_PER_SHARD)));

const shards = Array.from({ length: count }, (): Shard => ({ ms: 0, sources: [] }));

const lightest = (): Shard => {
  const open = shards.filter(({ sources: list }) => list.length < MAX_FILES_PER_SHARD);
  const pool = open.length > 0 ? open : shards;
  return pool.reduce((least, shard) => (shard.ms < least.ms ? shard : least));
};

costs.forEach(({ source, ms }) => {
  const shard = lightest();
  shard.ms += ms;
  shard.sources.push(source);
});

console.log(JSON.stringify(shards.map(({ sources: list }) => list.join(" "))));
