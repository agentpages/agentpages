import type { StateLimits, StateListParams, StateListResult } from "@agentpages/protocol";
import type { Principal } from "../access/principal.js";
import { type Handler, list, ok, parsed, query, refuse } from "../pipeline/index.js";
import { undeclared } from "./absent.js";
import { documentsPrefix } from "./keys.js";
import { seqOf } from "./records.js";
import { type Arrival, scopeOf, toRead, type Within } from "./scope.js";
import { listWithStates } from "./states.js";

export const stateList =
  ({ maxLiveBytes }: StateLimits) =>
  <P extends StateListParams>(arrival: Arrival<P, StateListResult>): Handler<P, StateListResult, Principal> =>
    query<P, Within, StateListResult>(arrival.schemas, {
      target: scopeOf(arrival, toRead),
      run: async ({ deps, params, principal, target: { page, scope } }, tx) => {
        const refused = await undeclared(tx, { page, principal, params });
        if (refused !== undefined) return refuse(refused);
        const { collection, states } = params;
        const listing = { tx, prefix: documentsPrefix(scope, collection), paging: params };
        const listed = await (states === true ? listWithStates(listing, { deps, scope, collection, maxLiveBytes }) : list(listing));
        if (!listed.ok) return listed;
        const { rows, next } = listed.value;
        const documents = rows.map(([, stored]) => stored);
        return ok(parsed(arrival.schemas.result, { documents, seq: await seqOf(tx, scope), ...next }));
      },
    });
