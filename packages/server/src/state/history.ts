import type { StateHistoryParams, StateHistoryResult } from "@agentpages/protocol";
import type { Principal } from "../access/principal.js";
import { editionsPrefix } from "../live/keys.js";
import { type Handler, list, ok, parsed, query } from "../pipeline/index.js";
import { type Arrival, scopeOf, toRead, type Within } from "./scope.js";

export const stateHistory = <P extends StateHistoryParams>(arrival: Arrival<P, StateHistoryResult>): Handler<P, StateHistoryResult, Principal> =>
  query<P, Within, StateHistoryResult>(arrival.schemas, {
    target: scopeOf(arrival, toRead),
    run: async ({ params, target: { scope } }, tx) => {
      const { rows, next } = await list({ tx, prefix: editionsPrefix(scope, params), paging: params, reverse: true });
      return ok(parsed(arrival.schemas.result, { revisions: rows.map(([, stored]) => stored), ...next }));
    },
  });
