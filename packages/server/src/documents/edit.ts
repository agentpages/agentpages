import { type DocEditParams, DocEditRequestSchema, type DocEditRequest, type DocEditResult, invalidParams, type StateLimits, TOOL_SCHEMAS, validate } from "@agentpages/protocol";
import { NEED } from "../access/permits.js";
import type { Agent } from "../access/principal.js";
import { edited } from "../live/edit.js";
import { rememberedBy } from "../pages/keys.js";
import type { Page } from "../pages/records.js";
import { existingPage } from "../pages/target.js";
import { type Handler, mutation, ok, parsed, refuse } from "../pipeline/index.js";
import { taught } from "../types/guides.js";
import { revisionOf, textOf } from "./text.js";

const { doc_edit: SCHEMAS } = TOOL_SCHEMAS;

/** `doc_edit` of a Store with these limits: one commit of every op, or none. The ops are checked once the page is found, whose type teaches their form. */
export const docEdit = (limits: StateLimits): Handler<DocEditParams, DocEditResult, Agent> => ({
  ...mutation<DocEditRequest, Page, DocEditResult>({ ...SCHEMAS, params: DocEditRequestSchema }, {
    target: existingPage(NEED.write),
    remembers: ({ pageId }) => rememberedBy(pageId),
    created: ({ seq }) => ({ seq }),
    run: taught(async (context, tx) => {
      const text = await textOf(tx, context.target);
      if (!text.ok) return text;
      const { requestId, params } = context;
      const asked = validate(SCHEMAS.params, params);
      if (!asked.ok) return refuse({ ...invalidParams({ requestId, issues: asked.issues }), code: "op_form" });
      const before = await revisionOf(tx, { page: context.target, named: text.value });
      const made = await edited(tx, { context, limits, named: text.value, edit: asked.value.ops });
      if (!made.ok) return made;
      const { commit, answer } = made.value;
      return ok(parsed(SCHEMAS.result, Object.assign({}, answer, { seq: commit.seq, revision: commit.changes[0]?.revision ?? before })));
    }),
  }),
  schemas: SCHEMAS,
});
