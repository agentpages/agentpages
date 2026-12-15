import type { Capability } from "@agentpages/protocol";
import { actorsUnder } from "../access/actor.js";
import { createHolds, type HoldLimits } from "../holds/holds.js";
import { createWaking } from "../holds/waking.js";
import type { Deps } from "../pipeline/index.js";
import type { Ports } from "../ports/ports.js";
import { checksWith } from "../types/checks.js";

/** What the Store says of itself, and how it names viewers and holds requests. */
interface Setup {
  capability: Capability;
  baseUrl: string;
  actorKey: string;
  holds: HoldLimits;
}

/** What every request of a Store works with. */
export const depsOf = (ports: Ports, { capability, baseUrl, actorKey, holds }: Setup): Deps => {
  const waking = createWaking(ports);
  return { ...ports, capability, baseUrl, actors: actorsUnder(actorKey), checks: checksWith(ports.compiler), waking, holds: createHolds({ waking, timers: ports.timers }, holds) };
};
