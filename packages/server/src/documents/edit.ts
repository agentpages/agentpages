import { type DocEditParams, type DocEditResult, type StateLimits, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import { edited } from "../live/edit.js";
import { pageEdit } from "../live/tools.js";
import { countIn, type Handler, ok, parsed } from "../pipeline/index.js";
import { pageScope, revisionKey } from "../state/keys.js";
import { taught } from "../types/guides.js";
import { textOf } from "./text.js";

const { doc_edit: SCHEMAS } = TOOL_SCHEMAS;

/** `doc_edit` of a Store with these limits: one commit of every op, or none. */
export const docEdit = (limits: StateLimits): Handler<DocEditParams, DocEditResult, Agent> =>
  pageEdit<DocEditParams, DocEditResult>(
    SCHEMAS,
    taught(async (context, tx) => {
      const text = await textOf(tx, context.target);
      if (!text.ok) return text;
      const before = countIn(await tx.get(revisionKey(pageScope(context.params.pageId), text.value)), "revision");
      const made = await edited(tx, { context, limits, named: text.value, edit: context.params.ops });
      if (!made.ok) return made;
      const { commit, committed, answer } = made.value;
      return ok({ result: parsed(SCHEMAS.result, Object.assign({}, answer, { seq: commit.seq, revision: commit.changes[0]?.revision ?? before })), committed });
    }),
  );
