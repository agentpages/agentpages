import type { ToolName } from "@agentpages/protocol";

const EVERY_CALL = `agentpages makes pages that people open in their browser.

For every call:
- \`pageId\` and \`opId\` are UUIDs that you choose, written in lowercase. Choose a new \`opId\` for every new change.
- If a call fails with \`retryable: true\` or gets no answer, repeat it with the same \`opId\` and the same input: it is applied once.
- A refused call did nothing. Its message says what to change: correct the input and send it, with the same \`opId\`. After a call that succeeded or got no answer, never send its \`opId\` with other input.
- A result with a \`nextCursor\` has a next page: send it back unchanged as \`cursor\`, with the same other input.`;

const DOCUMENTS = `Make a document of what people will read, discuss or change: a plan, a report, notes. Make a page of HTML only of what a document cannot hold, such as an app.

To make a document:
1. \`pages_publish\` with \`baseVersion: 0\`, a \`title\` and \`content: { "kind": "type", "typeId": "doc" }\`.
2. \`doc_edit\` with \`ops: [{ "op": "insert", "at": { "root": true }, "side": "end", "content": { "markdown": "…" } }]\`. Leave the title out of the text.
3. Give the person the \`url\`.

To change one, use \`doc_edit\` alone: \`ops: [{ "op": "replace", "target": { "find": "old words" }, "content": { "text": "new words" } }]\`. With \`suggest: true\` the edit is a suggestion that people accept or reject.

\`types_guide\` of \`doc\` teaches more: \`editing\` before you change or move whole blocks or sections, \`tables\` before you change a table, \`styling\` before you set colours, alignment or fonts, or write a footnote or a toggle, \`chips\` before you write a date, a mention or a dropdown, \`tabs\` before you make a tab or a file of one, \`visuals\` before you show a picture, a chart, a drawing, a formula, a diagram or another page, \`comments\` before you answer people, suggest a change or decide on a suggestion.

People comment on words and may send a thread to you: \`comments_list\` with \`to: "agent"\` lists those that wait.`;

const DECKS = `Make a deck when people want slides: publish it the same way with \`"typeId": "slides"\`, then write all its slides in one \`deck_edit\` with \`ops: [{ "op": "insert", "at": { "deck": true }, "side": "end", "content": { "html": "<section>…</section>" } }]\`. To change one, name slides and elements by the ids that \`deck_read\` and \`deck_edit\` return.`;

const BOARDS = `Make a whiteboard of what is better drawn than written, such as a diagram, a map or notes to sort: publish it the same way with \`"typeId": "whiteboard"\`, then draw it in one \`board_edit\` with \`ops: [{ "op": "insert", "elements": […], "arrange": { "as": "flow" } }]\`. To change one, name elements by the ids that \`board_read\` and \`board_edit\` return.

\`types_guide\` of \`whiteboard\` teaches more: \`drawing\` before you draw a flow chart, a mind map or notes, \`editing\` before you change, delete or read what people did.`;

/** What a server tells an agent before it calls any tool. */
export const instructionsOf = (tools: readonly ToolName[]): string =>
  [EVERY_CALL, ...(tools.includes("doc_edit") ? [DOCUMENTS] : []), ...(tools.includes("deck_edit") ? [DECKS] : []), ...(tools.includes("board_edit") ? [BOARDS] : [])].join("\n\n");
