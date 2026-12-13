import { browserTimers } from "@agentpages/protocol";
import { createMemoryPresences, unlimited } from "@agentpages/server";
import { randomUUID } from "node:crypto";
import { CAPABILITY, HOLD_LIMITS } from "../app/capability.js";
import type { Options } from "../app/options.js";
import { tokenAuthenticator } from "../auth/token.js";
import type { Secrets } from "./secrets.js";

/** The parts the command gives `open`: those of one person, on a computer of their own. */
export const partsWith = ({ key, ...user }: Secrets, maxWaitMs: number): Pick<Options, "key" | "authenticator" | "capability" | "holds" | "presences" | "limiter"> => ({
  key,
  authenticator: tokenAuthenticator(user),
  capability: { ...CAPABILITY, limits: { ...CAPABILITY.limits, maxWaitMs } },
  holds: HOLD_LIMITS,
  presences: createMemoryPresences({ timers: browserTimers, id: randomUUID }),
  limiter: unlimited,
});
