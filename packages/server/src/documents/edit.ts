import { type DocEditParams, type DocEditResult, type StateLimits, TOOL_SCHEMAS } from "@agentpages/protocol";
import { NEED } from "../access/permits.js";
import type { Agent } from "../access/principal.js";
import { edited } from "../live/edit.js";
import { rememberedBy } from "../pages/keys.js";
import type { Page } from "../pages/records.js";
import { existingPage } from "../pages/target.js";
import { type Handler, mutation, ok, parsed } from "../pipeline/index.js";
import { taught } from "../types/guides.js";
import { textOf } from "./text.js";

const { doc_edit: SCHEMAS } = TOOL_SCHEMAS;

/** `doc_edit` of a Store with these limits: one commit of every op, or none. */
export const docEdit = (limits: StateLimits): Handler<DocEditParams, DocEditResult, Agent> =>
  mutation<DocEditParams, Page, DocEditResult>(SCHEMAS, {
    target: existingPage(NEED.write),
    remembers: ({ pageId }) => rememberedBy(pageId),
    created: ({ seq }) => ({ seq }),
    run: taught(async (context, tx) => {
      const text = await textOf(tx, context.target);
      if (!text.ok) return text;
      const made = await edited(tx, { context, limits, named: text.value, edit: context.params.ops });
      if (!made.ok) return made;
      const { commit, answer } = made.value;
      const [revision] = commit.changes.map((change) => change.revision);
      return ok(parsed(SCHEMAS.result, Object.assign({}, answer, { seq: commit.seq, revision })));
    }),
  });
