import { type StateGetParams, type StateGetResult, toBase64 } from "@agentpages/protocol";
import type { Principal } from "../access/principal.js";
import { foundAt, modelOf, type Past } from "../live/find.js";
import { type Context, countIn, type Handler, ok, parsed, query } from "../pipeline/index.js";
import { documentKey } from "./keys.js";
import { type Arrival, scopeOf, toRead, type Within } from "./scope.js";

/** A live document as a revision left it, with its state. */
const pastOf = ({ deps, params }: Context<StateGetParams, Within>, { held, document, at, by }: Past): unknown => ({
  document: { ...params, data: {}, updatedAt: at, updatedBy: by },
  state: toBase64(modelOf(deps, held.model).state(document)),
});

export const stateGet = <P extends StateGetParams>(arrival: Arrival<P, StateGetResult>): Handler<P, StateGetResult, Principal> =>
  query<P, Within, StateGetResult>(arrival.schemas, {
    target: scopeOf(arrival, toRead),
    run: async ({ params, ...context }, tx) => {
      const { scope } = context.target;
      const document = await tx.get(documentKey(scope, params));
      const revision = params.revision ?? countIn(document, "revision");
      const past = await foundAt(tx, { scope, named: params, revision });
      if (past.ok) return ok(parsed(arrival.schemas.result, pastOf({ ...context, params: { ...params, revision } }, past.value)));
      return params.revision === undefined ? ok(parsed(arrival.schemas.result, { document: document ?? null })) : past;
    },
  });
