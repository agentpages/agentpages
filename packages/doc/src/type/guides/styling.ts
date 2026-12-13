/** What Markdown of documents has beyond the usual, and how a document looks. */
export const STYLING = `# How a document looks

## Markdown

- Words: \`<u>underlined</u>\`, \`<mark color="green">highlighted</mark>\`, \`<font color="red">coloured</font>\`. The colours are red, orange, yellow, green, blue, purple and gray.
- A toggle is \`<details>\` with a \`<summary>\`: what stands under it is hidden until a person opens it.
- A footnote is \`[^1]\` after the words, and \`[^1]: The note.\` on a line of its own. A read names it by the id of its note.
- \`::toc\` on a line of its own is a table of contents.
- A link to \`#the-risks\` goes to the heading "The risks".

## Change the look and keep the words

\`format\` puts styles on words, and \`set\` says what blocks are. Neither writes the words again, so comments stay and no guard is needed.

\`\`\`json
[
  { "op": "format", "target": { "find": "Friday" }, "bold": true, "highlight": "yellow" },
  { "op": "format", "target": { "find": "the checks" }, "link": "#k3f9a" },
  { "op": "set", "target": { "find": "The old one" }, "kind": "check", "checked": true },
  { "op": "set", "target": { "blocks": ["k3f9a"] }, "level": 2, "align": "center" },
  { "op": "set", "target": { "root": true }, "font": "serif", "width": "wide" }
]
\`\`\`

- \`false\` takes a style away. One you do not name stays.
- A list or a quote is the kind of each of its blocks: to make one of some paragraphs, name them all in one \`set\`.
- A link leads to an address that starts with \`https://\`, \`http://\` or \`mailto:\`, or to \`#\` and the id of a block. Any other is refused with \`bad_link\`.
- Use colours where they mean something, such as a risk, and headings and lists for the rest.`;
