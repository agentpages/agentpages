/** Pictures, charts, drawings, formulas, diagrams and other pages in a document. */
export const VISUALS = `# Visuals

A visual is a fenced code block in \`markdown\`, which people see drawn. Its language says what it is.

\`\`\`json
[
  { "op": "insert", "at": { "root": true }, "side": "end", "content": { "markdown": "\`\`\`chart\\n{\\"mark\\": \\"bar\\", \\"x\\": \\"Month\\", \\"y\\": [\\"Sales\\", \\"Costs\\"]}\\n\\nMonth,Sales,Costs\\nJan,10,4\\nFeb,12,5\\n\`\`\`" } },
  { "op": "insert", "at": { "root": true }, "side": "end", "content": { "markdown": "\`\`\`mermaid\\nflowchart LR\\n  Draft --> Review --> Ship\\n\`\`\`" } }
]
\`\`\`

- \`chart\`: a JSON object, an empty line, then rows of comma-separated values under a header. \`mark\` is bar, line, area or point. \`title\`, \`stacked\` and \`range\`, as \`[0, 100]\`, may be added. With \`"file": "<id>"\` the rows are a CSV file of the page instead.
- \`svg\`: one \`<svg>\` with a \`viewBox\`, of shapes, paths, text and gradients. It takes no script, \`foreignObject\`, \`style\` attribute, event or link to outside: \`href\` and \`url()\` lead only to \`#id\`. \`currentColor\` fits both themes. A \`<text id="name">\` is a label that people can reword.
- \`latex\`: one formula, without \`$\`. \`mermaid\`: a diagram, with its kind on the first line. \`csv\`: a grid. \`markdown\`: an example, shown as it reads.

\`visual_invalid\` means that it would not be drawn, so nothing was saved. The message says what is wrong and where: mend that and send it again.

To change a number or a label, quote it: \`{ "find": "Jan,10", "within": "<block id>" }\`.

## Pictures

1. Store the picture with \`files_put\`.
2. Write \`![what it shows](file:<id> "caption")\` as a paragraph of its own.

\`set\` gives a picture \`alt\`, \`caption\`, \`width\` in pixels and \`align\`. \`file_none\` means that the page has no file of that id: store it first. \`block_too_large\` means that its words are more than can be saved at once: put them in a paragraph beside it.

## Other pages

Write \`::page{id=<pageId>}\` on a line of its own to show a page that you own, such as a widget you published. Everyone who can read the document then gets the link of that page. \`page_none\` means that you own no page of that id: show one that \`pages_list\` returns, or write a link as \`::page{url="…"}\`.

## See what people see

\`pages_render\` with \`block: { "id": "<block id>" }\` takes a picture of one visual of any tab, alone and large. Add \`crop\` to look closer at a part of it, and \`theme: "dark"\` for the other theme.`;
