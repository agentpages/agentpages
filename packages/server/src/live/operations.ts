import type { LiveCalls, StateLimits } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import type { Handler } from "../pipeline/index.js";
import { liveEdit } from "./edit.js";
import { liveRead } from "./read.js";

type LiveHandlers = { readonly [C in keyof LiveCalls]: Handler<LiveCalls[C]["params"], LiveCalls[C]["result"], Agent> };

/** How a Store answers an agent's edits and reads of live documents. */
export const liveHandlers = (limits: StateLimits): LiveHandlers => ({ edit: liveEdit(limits), read: liveRead });
