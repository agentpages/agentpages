import { type DocReadParams, type DocReadResult, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Agent } from "../access/principal.js";
import { shown } from "../live/read.js";
import { pageRead } from "../live/tools.js";
import { type Handler, ok, parsed } from "../pipeline/index.js";
import { taught } from "../types/guides.js";
import { textOf } from "./text.js";

const { doc_read: SCHEMAS } = TOOL_SCHEMAS;

/** `doc_read`: what a document says now. */
export const docRead: Handler<DocReadParams, DocReadResult, Agent> = pageRead<DocReadParams, DocReadResult>(
  SCHEMAS,
  taught(async ({ deps, params: { view }, target: page }, tx) => {
    const text = await textOf(tx, page);
    if (!text.ok) return text;
    const read = await shown(tx, { deps, page, named: text.value, view });
    return read.ok ? ok(parsed(SCHEMAS.result, Object.assign({}, read.value.answer, { revision: read.value.revision }))) : read;
  }),
);
