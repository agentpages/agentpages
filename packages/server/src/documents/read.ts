import { type DocReadParams, type DocReadResult, TOOL_SCHEMAS } from "@agentpages/protocol";
import { NEED } from "../access/permits.js";
import type { Agent } from "../access/principal.js";
import { shown } from "../live/read.js";
import type { Page } from "../pages/records.js";
import { existingPage } from "../pages/target.js";
import { type Handler, ok, parsed, query } from "../pipeline/index.js";
import { textOf } from "./text.js";

const { doc_read: SCHEMAS } = TOOL_SCHEMAS;

/** `doc_read`: what a document says now. */
export const docRead: Handler<DocReadParams, DocReadResult, Agent> = query<DocReadParams, Page, DocReadResult, Agent>(SCHEMAS, {
  target: existingPage(NEED.read),
  run: async ({ deps, params: { view }, target: page }, tx) => {
    const text = await textOf(tx, page);
    if (!text.ok) return text;
    const read = await shown(tx, { deps, page, named: text.value, view });
    return read.ok ? ok(parsed(SCHEMAS.result, Object.assign({}, read.value.answer, { revision: read.value.revision }))) : read;
  },
});
