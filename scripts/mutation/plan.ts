import { openSources, remembered, rememberedRuns } from "./memory.ts";
import { scopeSince, sourcesIn } from "./scope.ts";
import { shardsOf } from "./shards.ts";

const scope = scopeSince(process.env.MUTATION_BASE ?? "");
const outcomes = remembered();
const chosen = sourcesIn(scope, { outcomes, open: openSources() });

const plan = (): string[] => {
  const shards = shardsOf(scope, { chosen, outcomes, runs: rememberedRuns() });
  console.error(`${scope.since ? "Since the base" : "Every mutant"}: ${chosen.length} sources, about ${shards.map(({ ms }) => Math.round(ms / 60_000)).join(", ")} minutes a shard.`);
  return shards.map(({ sources }) => sources.join(" "));
};

console.log(JSON.stringify(chosen.length === 0 ? [] : plan()));
