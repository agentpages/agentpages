import type { Capability, HostOperationName, HostOperations } from "@agentpages/protocol";
import type { Visitor } from "../access/principal.js";
import { COMMENTS_HOST_OPERATIONS } from "../comments/operations.js";
import { liveHandlers } from "../live/operations.js";
import { PAGES_HOST_OPERATIONS } from "../pages/host.js";
import type { Handler } from "../pipeline/index.js";
import { presenceOperations } from "../presence/set.js";

type PresenceHandlers = ReturnType<typeof presenceOperations>;

type HostHandlers = {
  readonly [O in Exclude<HostOperationName, keyof PresenceHandlers>]: Handler<HostOperations[O]["params"], HostOperations[O]["result"], Visitor>;
} & Partial<PresenceHandlers>;

/** The host operations of a Store that advertises `capability`. */
export const operationsOf = ({ presence }: Capability): HostHandlers => ({ ...PAGES_HOST_OPERATIONS, ...COMMENTS_HOST_OPERATIONS, ...(presence && presenceOperations(presence)) });

/** How a Store that advertises `state` answers an agent's edits and reads of live documents. */
export const liveHandlersOf = ({ state }: Capability): Partial<ReturnType<typeof liveHandlers>> => (state ? liveHandlers(state) : {});
