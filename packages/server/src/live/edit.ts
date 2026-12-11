import { LIVE_SCHEMAS, type LiveEditParams, type LiveEditResult, type StateLimits } from "@agentpages/protocol";
import type { Tx } from "@agentpages/storage";
import { NEED } from "../access/permits.js";
import type { Agent } from "../access/principal.js";
import { rememberedBy } from "../pages/keys.js";
import type { Page } from "../pages/records.js";
import { existingPage } from "../pages/target.js";
import { type Context, type Handler, mutation, ok, type Outcome } from "../pipeline/index.js";
import { type DocumentId, pageScope } from "../state/keys.js";
import { proposed } from "../state/propose.js";

/** An edit of one live document, in the form the model of its collection defines. */
export interface Edit {
  named: DocumentId;
  edit: unknown;
}

interface Editing extends Edit {
  /** The request that edits, on the page it edits. */
  context: Context<{ opId: string }, Page>;
  limits: StateLimits;
}

/**
 * An agent's edit of a live document, in the transaction of its request: the model makes it of the document as it is,
 * and what that changes is a commit like that of a `merge`.
 */
export const edited = async (tx: Tx, { context, limits, named, edit }: Editing): Promise<Outcome<LiveEditResult>> => {
  const page = context.target;
  const within = { ...context, target: { page, scope: pageScope(page.info.pageId) } };
  const made = await proposed(tx, { context: within, scope: "page", limits, ops: [{ op: "edit", ...named, edit }] });
  return made.ok ? ok({ commit: made.value.commit, answer: made.value.answers[0] }) : made;
};

/** The edit of an agent who owns the page, made once however often its request arrives. */
export const liveEdit = (limits: StateLimits): Handler<LiveEditParams, LiveEditResult, Agent> =>
  mutation<LiveEditParams, Page, LiveEditResult>(LIVE_SCHEMAS.edit, {
    target: existingPage(NEED.write),
    remembers: ({ pageId }) => rememberedBy(pageId),
    created: ({ commit }) => ({ seq: commit.seq }),
    run: (context, tx) => {
      const { collection, id, edit } = context.params;
      return edited(tx, { context, limits, named: { collection, id }, edit });
    },
  });
