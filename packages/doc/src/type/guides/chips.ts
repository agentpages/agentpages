/** Dates, people, choices and links to tabs in a line of text. */
export const CHIPS = `# Chips

A chip stands in a line for a day, a person, a choice or a tab, and shows the name that it has now. Write it in \`markdown\`:

- \`:date[2026-09-29]\` is a day. Use it for days that people plan by.
- \`:mention[me]\` is your person. Name others by the id that a read shows, as in \`:mention[Ann]{id=…}\`.
- \`:pick[To do]{enum=status}\` is a choice of the list \`status\`, which people change with a click. \`:pick[]{enum=status}\` is not chosen yet.
- \`:tab[Budget]\` is a link to that tab.

## Lists of choices

A list is a document of the collection \`enums\`. Make it with \`state_commit\` before you use it:

\`\`\`json
{ "scope": "page", "ops": [{ "op": "put", "collection": "enums", "id": "status", "data": { "name": "Status", "options": [{ "id": "todo", "name": "To do", "color": "gray" }, { "id": "done", "name": "Done", "color": "green" }] } }] }
\`\`\`

Then write chips of it with \`doc_edit\`:

\`\`\`json
[
  { "op": "insert", "at": { "root": true }, "side": "end", "content": { "markdown": "- [ ] Call Ann by :date[2026-09-29]: :pick[To do]{enum=status}" } }
]
\`\`\`

- To rename a choice, put the list again and keep the id of the choice: every chip of it shows the new name. Read the list first, for a put replaces all of it.
- Quote a chip by what it shows, such as \`Done\`. To change it, replace it with another chip.
- A chip that names nothing becomes plain text, and a notice says what there is to name. A read shows \`gone\` where the name went later.`;
