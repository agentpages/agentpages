import { type StateGetParams, type StateGetResult, toBase64 } from "@agentpages/protocol";
import type { Principal } from "../access/principal.js";
import { foundAt, keptAt, modelOf, type Past } from "../live/find.js";
import { type Context, countIn, type Handler, ok, parsed, query, refuse } from "../pipeline/index.js";
import { historyless, undeclared } from "./absent.js";
import { documentKey, revisionKey } from "./keys.js";
import { type Arrival, scopeOf, toRead, type Within } from "./scope.js";

/** A live document as a revision left it, with its state. One that is deleted is null, and keeps its state. */
const pastOf = ({ deps, params }: Context<StateGetParams, Within>, { held, document, at, by, deleted }: Past): unknown => ({
  document: deleted ? null : { ...params, data: {}, updatedAt: at, updatedBy: by },
  state: toBase64(modelOf(deps, held.model).state(document)),
});

const noRevision = ({ collection, id, revision }: StateGetParams, now: number): string => {
  const hint = now === 0 ? "It was never written." : `It is at revision ${now}. state_history has those kept of a live collection; leave revision out for the document as it is.`;
  return `There is no revision ${revision} of ${collection}/${id}. ${hint}`;
};

export const stateGet = <P extends StateGetParams>(arrival: Arrival<P, StateGetResult>): Handler<P, StateGetResult, Principal> =>
  query<P, Within, StateGetResult>(arrival.schemas, {
    target: scopeOf(arrival, toRead),
    run: async ({ params, ...context }, tx) => {
      const { page, scope } = context.target;
      const asked = params.revision === undefined ? undeclared : historyless;
      const refused = await asked(tx, { page, principal: context.principal, params });
      if (refused !== undefined) return refuse(refused);
      const document = await tx.get(documentKey(scope, params));
      const revision = params.revision ?? countIn(await tx.get(revisionKey(scope, params)), "revision");
      const past = await (params.revision === undefined ? keptAt : foundAt)(tx, { scope, named: params, revision });
      if (past.ok) return ok(parsed(arrival.schemas.result, pastOf({ ...context, params: { ...params, revision } }, past.value)));
      return params.revision === undefined ? ok(parsed(arrival.schemas.result, { document: document ?? null })) : refuse({ error: "NotFound", message: noRevision(params, countIn(await tx.get(revisionKey(scope, params)), "revision")) });
    },
  });
