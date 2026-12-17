import type { DocAnchor, Thread } from "@agentpages/protocol";
import type { Principal } from "../access/principal.js";
import { type Handler, ok, parsed, refuse } from "../pipeline/index.js";
import type { Arrival } from "../state/scope.js";
import { placed } from "./anchor.js";
import { isSent } from "./change.js";
import { headKey, spotKey } from "./keys.js";
import { changesIn, saveThread } from "./records.js";
import { commenting, entryOf } from "./write.js";

interface Starting {
  opId: string;
  quote?: string;
  anchor?: DocAnchor;
  body: string;
}

/** Section 5.4 of the spec: a new thread on the current version of the page, under the `opId` of its request. */
export const commentsStart = <P extends Starting>(arrival: Arrival<P, Thread>): Handler<P, Thread, Principal> =>
  commenting(arrival, {
    thread: ({ opId }) => opId,
    run: async (context, tx) => {
      const { params, target, at } = context;
      const { pageId, version } = target.info;
      const spot = { pageId, id: params.opId, createdAt: at };
      const [taken, head] = await tx.getMany([spotKey(spot), headKey(pageId)]);
      if (taken !== undefined) return refuse({ error: "InvalidParams", message: "opId: this is already the id of a thread of the page. Choose a new one." });
      const where = await placed(tx, context);
      if (!where.ok) return where;
      const first = { ...where.value, id: spot.id, pageId, version, status: "open", seq: 0, entries: [await entryOf(context)], ...(isSent(params) ? { to: "agent" } : {}) };
      tx.put(spotKey(spot), { createdAt: at });
      return ok(saveThread(tx, { spot, changes: changesIn(head), thread: parsed(arrival.schemas.result, first) }));
    },
  });
