import type { StateHistoryParams, StateHistoryResult } from "@agentpages/protocol";
import type { Principal } from "../access/principal.js";
import { editionsPrefix } from "../live/keys.js";
import { type Handler, list, ok, parsed, query, type Refusal, refuse } from "../pipeline/index.js";
import { historyless } from "./absent.js";
import { type Arrival, scopeOf, toRead, type Within } from "./scope.js";

const neverWritten = ({ collection, id }: StateHistoryParams): Refusal => ({ error: "NotFound", message: `${collection}/${id} was never written, so it has no history. state_list has the documents of ${collection}.` });

export const stateHistory = <P extends StateHistoryParams>(arrival: Arrival<P, StateHistoryResult>): Handler<P, StateHistoryResult, Principal> =>
  query<P, Within, StateHistoryResult>(arrival.schemas, {
    target: scopeOf(arrival, toRead),
    run: async ({ params, principal, target: { page, scope } }, tx) => {
      const refused = await historyless(tx, { page, principal, params });
      if (refused !== undefined) return refuse(refused);
      const listed = await list({ tx, prefix: editionsPrefix(scope, params), paging: params, reverse: true });
      if (!listed.ok) return listed;
      const { rows, next } = listed.value;
      if (rows.length === 0 && params.cursor === undefined && principal.kind === "agent") return refuse(neverWritten(params));
      return ok(parsed(arrival.schemas.result, { revisions: rows.map(([, stored]) => stored), ...next }));
    },
  });
