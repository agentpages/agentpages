import { LIVE_SCHEMAS, type LiveEditParams, type LiveEditResult, type StateLimits } from "@agentpages/protocol";
import type { Tx } from "@agentpages/storage";
import type { Agent } from "../access/principal.js";
import type { Page } from "../pages/records.js";
import { type Context, type Handler, ok, type Outcome } from "../pipeline/index.js";
import { type DocumentId, pageScope } from "../state/keys.js";
import { proposed } from "../state/propose.js";
import { pageEdit } from "./tools.js";

/** An edit of one live document, in the form the model of its collection defines. */
interface Edit {
  named: DocumentId;
  edit: unknown;
}

interface Editing extends Edit {
  /** The request that edits, on the page it edits. */
  context: Context<{ opId: string }, Page>;
  limits: StateLimits;
  isQuiet?: true;
}

/**
 * An agent's edit of a live document, in the transaction of its request: the model makes it of the document as it is,
 * and what that changes is a commit like that of a `merge`.
 */
export const edited = async (tx: Tx, { named, edit, ...editing }: Editing): Promise<Outcome<LiveEditResult & { seq: number; committed?: number }>> => {
  const page = editing.context.target;
  const context = { ...editing.context, target: { page, scope: pageScope(page.info.pageId) } };
  const made = await proposed(tx, { ...editing, context, scope: "page", ops: [{ op: "edit", ...named, edit }] });
  return made.ok
    ? ok({ commit: made.value.commit, seq: made.value.seq, ...(made.value.committed !== undefined && { committed: made.value.committed }), answer: made.value.answers[0] })
    : made;
};

/** The edit of an agent who owns the page, made once however often its request arrives. */
export const liveEdit = (limits: StateLimits): Handler<LiveEditParams, LiveEditResult, Agent> =>
  pageEdit<LiveEditParams, LiveEditResult>(LIVE_SCHEMAS.edit, async (context, tx) => {
    const { collection, id, edit } = context.params;
    const made = await edited(tx, { context, limits, named: { collection, id }, edit });
    return made.ok ? ok({ result: { commit: made.value.commit, answer: made.value.answer }, committed: made.value.committed }) : made;
  });
