import type { Viewer } from "@agentpages/protocol";
import type { Requests } from "../requests/ask.js";
import { mapped } from "../requests/outcomes.js";
import type { CallResult } from "../requests/types.js";

export interface Identity {
  /** The viewer, or `null` for an anonymous one. */
  get(): Promise<CallResult<Viewer | null>>;
}

export const createIdentity = (requests: Requests): Identity => ({
  get: async () => mapped(await requests.ask({ method: "agentpages/identity/get", params: {} }), (got) => got.viewer),
});
