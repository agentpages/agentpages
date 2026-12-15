import { type DocEditParams, type DocEditResult, MAIN, type StateLimits, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import { edited } from "../live/edit.js";
import { pageEdit } from "../live/tools.js";
import { type Handler, ok, parsed } from "../pipeline/index.js";
import { taught } from "../types/guides.js";
import { tabOf } from "./text.js";

/** `doc_edit` of a Store with these limits: one commit of every op, or none. */
export const docEdit = (limits: StateLimits): Handler<DocEditParams, DocEditResult, Agent> =>
  pageEdit<DocEditParams, DocEditResult>(
    TOOL_SCHEMAS.doc_edit,
    taught(async (context, tx) => {
      const { params, target: page, deps } = context;
      const tab = await tabOf(tx, { deps, page, tab: params.tab ?? MAIN });
      if (!tab.ok) return tab;
      const { named, names } = tab.value;
      const made = await edited(tx, { context, limits, named, edit: { ops: params.ops, names } });
      if (!made.ok) return made;
      const { commit, committed, answer } = made.value;
      const [revision] = commit.changes.map((change) => change.revision);
      return ok({ result: parsed(TOOL_SCHEMAS.doc_edit.result, Object.assign({}, answer, { seq: commit.seq, revision })), committed });
    }),
  );
