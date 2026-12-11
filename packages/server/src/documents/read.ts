import { type DocReadParams, type DocReadResult, MAIN, TOOL_SCHEMAS } from "@agentpages/protocol";
import { NEED } from "../access/permits.js";
import type { Agent } from "../access/principal.js";
import { shown } from "../live/read.js";
import type { Page } from "../pages/records.js";
import { existingPage } from "../pages/target.js";
import { type Handler, ok, parsed, query } from "../pipeline/index.js";
import { sinceOf } from "./since.js";
import { tabOf } from "./text.js";

const { doc_read: SCHEMAS } = TOOL_SCHEMAS;

/** `doc_read`: what a tab of a document says now, or said at a revision. */
export const docRead: Handler<DocReadParams, DocReadResult, Agent> = query<DocReadParams, Page, DocReadResult, Agent>(SCHEMAS, {
  target: existingPage(NEED.read),
  run: async ({ deps, params: { view, tab: asked = MAIN, revision }, target: page }, tx) => {
    const tab = await tabOf(tx, { deps, page, tab: asked });
    if (!tab.ok) return tab;
    const since = await sinceOf(tx, { page, view, tab: tab.value });
    if (!since.ok) return since;
    const { named, names } = tab.value;
    const read = await shown(tx, { deps, page, named, view: { view, names, ...since.value }, ...(revision === undefined ? {} : { revision }) });
    return read.ok ? ok(parsed(SCHEMAS.result, Object.assign({}, read.value.answer, { revision: read.value.revision }))) : read;
  },
});
