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

const measured = new Map<string, number>();
remembered().forEach(({ source, ms }) => {
  measured.set(source, (measured.get(source) ?? 0) + ms);
});

const costOf = (source: string): number => measured.get(source) ?? statSync(source).size * MS_PER_BYTE;

const costs = mutatedSources()
  .map((source) => ({ source, ms: costOf(source) }))
  .toSorted((a, b) => b.ms - a.ms);

const total = costs.reduce((sum, { ms }) => sum + ms, 0);

/** GitHub Actions caps a matrix at 256 jobs. */
const MAX_SHARDS = 200;

const count = Math.min(MAX_SHARDS, Math.max(1, Math.ceil(total / SHARD_MS)));

const shards = Array.from({ length: count }, (): Shard => ({ ms: 0, sources: [] }));

const lightest = (): Shard => shards.reduce((least, shard) => (shard.ms < least.ms ? shard : least));

costs.forEach(({ source, ms }) => {
  const shard = lightest();
  shard.ms += ms;
  shard.sources.push(source);
});

console.log(JSON.stringify(shards.map(({ sources }) => sources.join(" "))));
