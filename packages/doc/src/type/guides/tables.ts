/** How to write and change a table. */
export const TABLES = `# Tables

Write a table as a pipe table. A cell holds paragraphs and lists: \`<br>\` starts a new line in it.

\`\`\`json
[
  { "op": "insert", "at": { "root": true }, "side": "end", "content": { "markdown": "| Step | Owner |\\n|---|---|\\n| Draft | Ann<br>Ben |" } }
]
\`\`\`

## Rows, columns and cells

A table is one block. Name it by its id, with \`row\`, \`col\` or both for a part of it. They count from 1, and the header is row 1. \`cell_none\` means that there is no such row or column: the message says how many there are.

\`\`\`json
[
  { "op": "insert", "at": { "blocks": ["t7m2q"], "row": 2 }, "side": "after", "content": { "markdown": "| Launch | Tue |" } },
  { "op": "replace", "target": { "blocks": ["t7m2q"], "row": 2, "col": 2 }, "ifHash": "5e6f7a8b", "content": { "text": "Wed" } },
  { "op": "set", "target": { "blocks": ["t7m2q"], "col": 1 }, "width": 240 }
]
\`\`\`

- To change words in a cell, quote them with \`find\`, as anywhere. That needs no guard.
- To replace or delete cells takes the hash of the whole table as \`ifHash\`. An empty cell needs none.
- New rows are lines of a pipe table without a header. A new column is a line for each row, the header first.
- \`set\` gives cells \`align\` and \`color\`, a column \`width\` in pixels, and the table \`header\`. \`colspan\` and \`rowspan\` merge cells, from the first on: their words are all kept. 1 splits them again.
- \`row_too_large\` means that a row has more text than can be saved at once. Put long text beside the table, and let the cell say where.`;
