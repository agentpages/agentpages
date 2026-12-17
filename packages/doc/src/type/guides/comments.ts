/** What people and an agent say to each other about a document: threads on its words, and suggestions in them. */
export const COMMENTS = `# Comments and suggestions

## Answer a thread

1. \`comments_list\` with \`to: "agent"\` lists the threads that wait for you. The last \`seq\` you saw as \`since\` lists only what changed after it.
2. Find what a thread is on. \`words\` are what it is on now, and \`anchor.id\` is their tab: send that as \`tab\`. In a read the words are between \`<comment thread="…">\` and \`</comment>\`, and the line of a whole block or cell has \`comment=…\`. A thread without \`words\` was on the words in \`quote\`, which are gone, or is about the whole document.
3. Do what the last entry asks, if your person would want it. If it is a question, answer it and change nothing.
4. \`comments_reply\` in a sentence or two: what you changed, or why you did not.

Leave the thread open: the person who asked decides whether it is done. Resolve it when you are told to.

- \`comments_start\` puts a note of your own on words you quote as \`anchor\`, or on one block or cell: \`{ "blocks": ["k3f9a"] }\`. A picture, a chart and an empty block are blocks too. \`char_gone\` is for letters that an editor names: quote the words instead.
- \`anchors_affected\` means that your edit removes all words of a thread. Keep some of them, or name the thread in \`detach\` when your person would let it go.

## Suggest a change

With \`"suggest": true\` beside the \`ops\`, people see the edit as a suggestion and accept or reject it. Suggest when you were asked to review, or when the text is somebody else's. Else edit.

\`\`\`json
[
  { "op": "replace", "target": { "find": "Friday" }, "content": { "text": "Monday" } }
]
\`\`\`

- One call is one suggestion. Send changes that people may decide on apart in calls apart.
- Styles, splits and joins cannot be suggested: \`not_proposable\` says what can.
- In a read, \`<ins s="…" by="…">\` is suggested to come and \`<del s="…" by="…">\` to go. The line of a block has \`ins=\`, \`del=\`, \`set=\` or \`move=\` when all of it is.
- \`suggestion_open\` means that the words are part of what somebody else suggests. Leave them, and say in a thread what you think.

## Decide on a suggestion

Only when your person tells you to. \`{ "op": "accept", "suggestion": "…" }\` makes the change, and \`reject\` takes it back. \`"all"\` is every suggestion of the tab. \`suggestion_none\` means that it was decided on already. After \`decision_too_large\`, decide on fewer at once.`;
