import type { ToolName } from "@agentpages/protocol";

const PAGES = "agentpages makes pages that people open in their browser.";

const DOCUMENTS = `Make a document of what people will read, discuss or change: a plan, a report, notes. Make a page of HTML only of what a document cannot hold, such as an app.

To make a document:
1. \`pages_publish\` with \`baseVersion: 0\`, a \`title\` and \`content: { "kind": "type", "typeId": "doc" }\`.
2. \`doc_edit\` with \`ops: [{ "op": "insert", "at": { "root": true }, "side": "end", "content": { "markdown": "…" } }]\`. Leave the title out of the text.
3. Give the person the \`url\`.

To change one, use \`doc_edit\` alone: quote words with \`find\`, or name blocks by the ids that \`doc_read\` and \`doc_edit\` return.`;

const DECKS = `Make a deck when people want slides: publish it the same way with \`"typeId": "slides"\`, then write all its slides in one \`deck_edit\` with \`ops: [{ "op": "insert", "at": { "deck": true }, "side": "end", "content": { "html": "<section>…</section>" } }]\`. To change one, name slides and elements by the ids that \`deck_read\` and \`deck_edit\` return.`;

const BOARDS = `Make a whiteboard of what is better drawn than written, such as a diagram, a map or notes to sort: publish it the same way with \`"typeId": "whiteboard"\`, then draw it in one \`board_edit\` with \`ops: [{ "op": "insert", "elements": […], "arrange": { "as": "flow" } }]\`. To change one, name elements by the ids that \`board_read\` and \`board_edit\` return.`;

/** What a server tells an agent before it calls any tool. */
export const instructionsOf = (tools: readonly ToolName[]): string =>
  [PAGES, ...(tools.includes("doc_edit") ? [DOCUMENTS] : []), ...(tools.includes("deck_edit") ? [DECKS] : []), ...(tools.includes("board_edit") ? [BOARDS] : [])].join("\n\n");
