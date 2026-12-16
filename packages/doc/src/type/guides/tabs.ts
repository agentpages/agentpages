/** The tabs of a document, what they said before, and files of them. */
export const TABS = `# Tabs of a document

Most documents need one tab, \`main\`. Make another for what people read apart from the rest, such as an appendix.

## Make, name and order tabs

A tab is a document of the collection \`tabs\`, under the id you choose. Make it with \`state_commit\`:

\`\`\`json
{ "scope": "page", "ops": [{ "op": "put", "collection": "tabs", "id": "budget", "data": { "name": "Budget", "order": 1 } }] }
\`\`\`

Then send its id as \`tab\` to \`doc_edit\` and \`doc_read\`. All ops of one call are in one tab.

- Tabs come in the order of \`order\`, a number. \`parent\` is the id of the tab that one is under.
- \`main\` is there from the start, with the order 0. Put a document \`main\` to name it.
- To remove a tab, delete its document of \`tabs\`.
- \`tab_none\` means that there is no such tab. The view \`tabs\` lists them.

## What a tab said before

- The view \`since\` shows what changed after a \`revision\`. Use it to see what people did since you last read. \`@gap 5\` stands for five blocks that did not change, \`@gone b7\` for one that went.
- \`revision\` beside the view reads the tab as it was then. \`state_history\` of the collection \`body\` lists the revisions of a tab.

## Files

\`pages_export\` saves a tab as Markdown or Word, and \`doc_import\` makes a new tab of a Word file. Tell your person what \`losses\` or \`notices\` name, if they would miss it.`;
