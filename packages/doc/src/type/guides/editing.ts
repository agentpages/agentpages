/** More than one edit by quote needs. The blocks of JSON are the `ops` of one `doc_edit` each. */
export const EDITING = `# Editing a document

Send ops that belong together in one call. A later op cannot see what an earlier one writes, and two ops on the same words or blocks are refused with \`overlap\`: make them one op. \`no_change\` means that the document says already what you send. Inserts in the same place land in the order you send them.

## Words

\`\`\`json
[
  { "op": "replace", "target": { "find": "Friday" }, "content": { "text": "Monday" } },
  { "op": "insert", "at": { "find": "the checks pass" }, "side": "after", "content": { "text": " twice" } },
  { "op": "delete", "target": { "find": "The old one" }, "force": true }
]
\`\`\`

- Case, spacing and the kind of quotation marks of a quote do not matter. A quote lies within one block: \`find_none\` says so, or shows the closest words there are.
- \`find_repeats\` numbers the places. Send the number as \`nth\`, \`"all": true\` for every place, look only \`within\` a block or section, or quote more words. The \`search\` view numbers them the same way.
- \`text\` in place of words keeps their bold or link. To set a style, replace the words with \`markdown\`. Markdown with more than words in it, such as a heading, cannot take the place of some words: \`not_inline\` says what to send.
- Words that are all their block holds are the whole block. To delete them needs a guard.

## Blocks

Name whole blocks by id, as \`doc_read\` and the result of an edit print them: \`@k3f9a 1a2b3c4d\` is the id and the hash.

\`\`\`json
[
  { "op": "replace", "target": { "blocks": ["k3f9a"] }, "ifHash": "1a2b3c4d", "content": { "markdown": "## Open risks" } },
  { "op": "insert", "at": { "blocks": ["k3f9a"] }, "side": "end", "content": { "markdown": "- Moving the data" } }
]
\`\`\`

- The guard shows that you know what goes. Without one the op is refused with \`guard_missing\`. \`guard_mismatch\` means that somebody changed the block since you read it: look at \`current\`, keep what they wrote, and send the hash it has now. Send one hash for each block. \`force\` is for text you may throw away unread.
- An item or a quote goes with everything under it, and its hash covers that too. A heading is only its own line: to remove or move a section, name each of its blocks.
- Blocks to replace must follow each other. For others, \`blocks_apart\` asks for an op each.
- The first of the new blocks keeps the id of the one it replaces. \`block_gone\` means that the block was removed: read the outline.
- \`before\` and \`after\` put blocks beside the target, \`start\` and \`end\` inside it. Of a heading that is its section, of an item or a quote what it holds, of \`root\` the document.

## Put blocks elsewhere, or part and join them

\`\`\`json
[
  { "op": "move", "target": { "blocks": ["k3f9a"] }, "at": { "root": true }, "side": "end" },
  { "op": "split", "target": { "find": "We ship on Monday" } }
]
\`\`\`

- \`move\` takes blocks along with what is under them, and they keep their ids. Never write blocks again to move them: comments on them would be lost.
- \`split\` starts a new block after the words you quote. \`join\` makes blocks that follow each other one, with the id of the first.
- \`wrong_target\` means that an op cannot be done to what it names, such as joining a table. The message says what it takes.

## A long document

Write the headings first, each with a pending block that says what will come, so that people see the plan. Then fill one after the other. A pending block and an empty one need no guard.

\`\`\`json
[
  { "op": "insert", "at": { "root": true }, "side": "end", "content": { "markdown": "## Costs\\n\\n::pending[Costs: the two offers, side by side]" } }
]
\`\`\`

Change only what you were asked to. Read \`notices\` in the result: they name each style or link an edit dropped.`;
