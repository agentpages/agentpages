/** What an agent reads before its first whiteboard. The blocks of JSON are the `ops` of one `board_edit` each. */
export const DRAWING = `# Drawing on a whiteboard

A board shows how things belong together. What is read from top to bottom is better as a document, and what one person presents step by step as slides.

## Every board

- Begin with a title, a \`text\` of size \`xl\` that says what the board is about.
- One thought for each element, in a few words. What people said is quoted as they said it.
- Let a color mean one thing. Use two or three, and leave the rest plain. A short key under the title says what they mean.
- What others put on the board stays as it is, also when it is untidy. Offer to tidy it, and wait for a yes.

## A process

- Give no coordinates to the steps. Send \`flow\` with \`"direction": "down"\`: more than five steps to the right become a strip that nobody can read.
- Diamonds ask, rectangles do. Name the answer on every line that leaves a diamond.
- A step that several ways lead to is there once. A rule or a reminder is no step: put it beside the drawing, without a line.

\`\`\`json
[
  { "op": "insert", "elements": [{ "kind": "text", "text": "How we hire", "text-size": "xl", "size": [500, 60] }, { "kind": "text", "text": "Green: goes on. Red: ends here.", "size": [500, 40] }], "arrange": { "as": "column", "gap": 10 }, "at": { "x": 0, "y": 0 } },
  { "op": "insert", "elements": [
    { "id": "fit", "kind": "shape", "shape": "diamond", "text": "Fits the job?" },
    { "id": "talk", "kind": "shape", "text": "First talk", "fill": "green" },
    { "id": "no", "kind": "shape", "text": "Thank them", "fill": "red" },
    { "kind": "line", "from": "fit", "to": "talk", "text": "yes" },
    { "kind": "line", "from": "fit", "to": "no", "text": "no" }
  ], "arrange": { "as": "flow", "direction": "down" }, "at": { "x": 0, "y": 160 } }
]
\`\`\`

## Notes in groups

Make three to six groups, none of a single note. Insert each group on its own, as a column under a heading of one or two words. A heading of 200 by 80 is as wide as a note and has room for two lines. Start the columns 280 apart, all at one height.

\`\`\`json
[
  { "op": "insert", "elements": [{ "kind": "text", "text": "Speed", "text-size": "l", "size": [200, 80] }, { "kind": "sticky", "text": "Opens slowly", "fill": "pink" }, { "kind": "sticky", "text": "Hangs on large files", "fill": "pink" }], "arrange": { "as": "column", "gap": 20 }, "at": { "x": 0, "y": 160 } },
  { "op": "insert", "elements": [{ "kind": "text", "text": "Praise", "text-size": "l", "size": [200, 80] }, { "kind": "sticky", "text": "Easy to share", "fill": "green" }, { "kind": "sticky", "text": "Quick answers", "fill": "green" }], "arrange": { "as": "column", "gap": 20 }, "at": { "x": 280, "y": 160 } }
]
\`\`\`

## Before you say it is done

Call \`pages_render\` with a \`viewport\` of 1500 by 900, which shows the whole board. Mend lines that run through something, and a board so wide that its words are hard to read.`;
