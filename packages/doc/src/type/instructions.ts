/** How an agent fills a document. Its example is a commit that a Store accepts. */
export const INSTRUCTIONS = `A document is the tree collection \`blocks\`. Each block is one document of it.

- Its \`id\` is yours to choose: letters, digits, \`-\` and \`_\`.
- \`parent\` is \`null\` for a top-level block, or the \`id\` of the block it is nested under. Any block can hold any other.
- \`index\` orders the blocks that share a parent. It is digits and letters, compared character by character, digits before \`A-Z\` before \`a-z\`, and never ends in \`0\`. Under a parent that has no blocks yet, use \`a1\` to \`a9\`, then \`b1\` to \`b9\`, and so on. Otherwise read the siblings with \`state_list\` first, because the blocks a person made have indexes such as \`V01kPqZ\`:
  - After the last sibling use its index plus \`V\`. For several blocks, or after \`z9\`, use that index plus \`a1\`, plus \`a2\`, and so on.
  - Between two siblings use the index of the first plus \`V\`: \`a1V\` between \`a1\` and \`a2\`. When the second index starts with all of the first, put zeros before the \`V\`, one more than the second has there: \`a10V\` between \`a1\` and \`a1V\`, \`a100V\` between \`a1\` and \`a10V\`.
  - Before the first sibling use \`0V\`, with one more zero than the first index starts with.
- \`kind\` is \`paragraph\`, \`quote\`, \`heading\` (with \`level\` 1 to 3), \`list-item\` (with \`list\`: \`bullet\` or \`ordered\`), \`code\` or \`divider\`. One \`list-item\` is one point of a list; there is no block around the list.
- Text is \`content\`: a list of spans \`{ "text": "…" }\`, each with \`"bold": true\`, \`"italic": true\`, \`"code": true\` or \`"link": "https://…"\` where wanted. Leave a mark out rather than send \`false\`. A link starts with \`https://\`, \`http://\` or \`mailto:\`. A \`code\` block has \`text\`, one string, instead; a \`divider\` has neither.

Put a parent before its children in \`ops\`. Send \`ifRevision: 0\` when you create a block and the block's \`revision\` when you change one. On \`Conflict\` call \`state_list\` and decide again, because a person may be typing there. To change one block, \`put\` that block alone, with all of its fields. Deleting a block deletes every block nested under it.

This \`state_commit\` writes a heading, a paragraph and a list of two points, the first with a point nested under it:

\`\`\`json
{
  "pageId": "<the page's id>",
  "scope": "page",
  "opId": "<a new UUID>",
  "ops": [
    { "op": "put", "collection": "blocks", "id": "title", "ifRevision": 0, "data": { "parent": null, "index": "a1", "kind": "heading", "level": 1, "content": [{ "text": "Plan" }] } },
    { "op": "put", "collection": "blocks", "id": "intro", "ifRevision": 0, "data": { "parent": null, "index": "a2", "kind": "paragraph", "content": [{ "text": "We ship on " }, { "text": "Friday", "bold": true }, { "text": "." }] } },
    { "op": "put", "collection": "blocks", "id": "first", "ifRevision": 0, "data": { "parent": null, "index": "a3", "kind": "list-item", "list": "bullet", "content": [{ "text": "Test" }] } },
    { "op": "put", "collection": "blocks", "id": "first-a", "ifRevision": 0, "data": { "parent": "first", "index": "a1", "kind": "list-item", "list": "bullet", "content": [{ "text": "In Chrome and Firefox" }] } },
    { "op": "put", "collection": "blocks", "id": "second", "ifRevision": 0, "data": { "parent": null, "index": "a4", "kind": "list-item", "list": "bullet", "content": [{ "text": "Release" }] } }
  ]
}
\`\`\`

A page keeps the editor it was published with. To give it the newest one, call \`pages_publish\` with the page's current \`version\` as \`baseVersion\` and the newest \`typeVersion\`.
`;
