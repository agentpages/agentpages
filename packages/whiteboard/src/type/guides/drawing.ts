import { BOARD_COLORS, MOST_BOARD_OPS, MOST_BOARD_TEXT } from "@agentpages/protocol";

/** What to draw on a board, and how. The blocks of JSON are the `ops` of one `board_edit` each. */
export const DRAWING: string = `# Drawing a board

A board shows how things hang together: steps, ideas around a theme, notes to sort. Text to read from top to bottom is better as a document.

Send a whole diagram as one \`insert\`. Give its elements ids of your own, so that its lines can name them, and leave out their \`at\` and \`size\`: \`arrange\` places them, and each is as large as its words need. An edit has at most ${String(MOST_BOARD_OPS)} ops, and each finds the board as the ops before it left it.

## Every board

- Start with a title: a \`text\` of size \`xl\`.
- One thought for each element, in a few words. Keep the words people used, without quotation marks. \`text\` is at most ${String(MOST_BOARD_TEXT)} characters, and \`\\n\` breaks a line.
- Let a colour mean one thing, and use two or three. A \`text\` has a \`color\`, a \`sticky\` a \`fill\`, and a \`shape\` both. The colours are ${BOARD_COLORS.join(", ")}.

## A flow chart

Rectangles do, diamonds ask, ellipses start and end. Name the answer on each line that leaves a diamond. \`flow\` puts each element after those its lines come from: send \`"direction": "down"\` for more than five steps.

Lines are straight, so each line goes from a step to one right after it. A line that skips a step or goes back runs across others. Give each way its own end, as the two that thank someone here, and write a way back into the step: \`"text": "Ask for the steps, then try again"\`.

\`\`\`json
[
  { "op": "insert", "elements": [{ "id": "title", "kind": "text", "text": "How we hire", "text-size": "xl" }], "at": { "x": 0, "y": 0 } },
  { "op": "insert", "at": { "beside": "title", "side": "below" }, "arrange": { "as": "flow", "direction": "down" }, "elements": [
    { "id": "start", "kind": "shape", "shape": "ellipse", "text": "Application in" },
    { "id": "fits", "kind": "shape", "shape": "diamond", "text": "Fits the job?" },
    { "id": "talk", "kind": "shape", "text": "First talk" },
    { "id": "task", "kind": "shape", "text": "Take-home task" },
    { "id": "good", "kind": "shape", "shape": "diamond", "text": "Good enough?" },
    { "id": "offer", "kind": "shape", "text": "Make an offer", "fill": "green" },
    { "id": "thanks", "kind": "shape", "shape": "ellipse", "text": "Thank them", "fill": "red" },
    { "id": "thanks2", "kind": "shape", "shape": "ellipse", "text": "Thank them", "fill": "red" },
    { "kind": "line", "from": "start", "to": "fits" },
    { "kind": "line", "from": "fits", "to": "talk", "text": "yes" },
    { "kind": "line", "from": "fits", "to": "thanks", "text": "no" },
    { "kind": "line", "from": "talk", "to": "task" },
    { "kind": "line", "from": "task", "to": "good" },
    { "kind": "line", "from": "good", "to": "offer", "text": "yes" },
    { "kind": "line", "from": "good", "to": "thanks2", "text": "no" }
  ] }
]
\`\`\`

## A mind map

The theme in the middle, a branch for each part of it, and its points after each branch. Lines without a head, and a \`gap\` of 240, so that the lines to the outer points pass the inner ones.

\`\`\`json
[
  { "op": "insert", "arrange": { "as": "flow", "direction": "right", "gap": 240 }, "elements": [
    { "id": "spain", "kind": "shape", "shape": "ellipse", "text": "Launch in Spain", "text-size": "l", "fill": "yellow" },
    { "id": "product", "kind": "shape", "text": "Product", "fill": "blue" },
    { "id": "selling", "kind": "shape", "text": "Marketing", "fill": "green" },
    { "id": "app", "kind": "shape", "text": "Translate the app" },
    { "id": "euros", "kind": "shape", "text": "Prices in euros" },
    { "id": "press", "kind": "shape", "text": "Press in Madrid" },
    { "id": "site", "kind": "shape", "text": "A Spanish website" },
    { "kind": "line", "from": "spain", "to": "product", "head": "none" },
    { "kind": "line", "from": "spain", "to": "selling", "head": "none" },
    { "kind": "line", "from": "product", "to": "app", "head": "none" },
    { "kind": "line", "from": "product", "to": "euros", "head": "none" },
    { "kind": "line", "from": "selling", "to": "press", "head": "none" },
    { "kind": "line", "from": "selling", "to": "site", "head": "none" }
  ] }
]
\`\`\`

## Notes in columns

A column for each theme: its heading, then its notes, as one \`insert\` with \`"as": "column"\`. Start the columns 260 apart, at one height. Notes not yet sorted go in one \`insert\` with \`"as": "grid"\`.

\`\`\`json
[
  { "op": "insert", "elements": [{ "kind": "text", "text": "Sprint 14", "text-size": "xl" }], "at": { "x": 0, "y": 0 } },
  { "op": "insert", "at": { "x": 0, "y": 100 }, "arrange": { "as": "column", "gap": 20 }, "elements": [
    { "kind": "text", "text": "Went well", "text-size": "l", "size": [200, 50] },
    { "kind": "sticky", "text": "Shipped search on time", "fill": "green" },
    { "kind": "sticky", "text": "Pairing on the API", "fill": "green" }
  ] },
  { "op": "insert", "at": { "x": 260, "y": 100 }, "arrange": { "as": "column", "gap": 20 }, "elements": [
    { "kind": "text", "text": "To improve", "text-size": "l", "size": [200, 50] },
    { "kind": "sticky", "text": "Reviews wait two days", "fill": "pink" },
    { "kind": "sticky", "text": "Flaky tests", "fill": "pink" }
  ] }
]
\`\`\`

## Lines, groups and pictures

- A line runs \`from\` one element \`to\` another, a \`sticky\`, \`text\`, \`shape\` or \`picture\`, and follows them when they move. \`attribute_missing\` means that it lacks one of them. \`end_unfit\` means that both name one element, or one that cannot hold a line. \`head\` is \`end\`, \`both\` or \`none\`, and \`stroke-style\` \`dashed\` or \`dotted\` draws a weaker tie.
- A \`group\` keeps what it \`holds\` together: \`{ "kind": "group", "holds": [ … ] }\`. It is placed and arranged as one.
- A picture is a file of the page: store it with \`files_put\`, then insert \`{ "kind": "picture", "file": "<id>", "alt": "what it shows" }\`. \`file_none\` means that the page has no file of that id.

## Look before you say it is done

\`findings\` in the answer lists what to mend, and you mend it before you go on: an \`overlap\` with \`place\`, words that do not fit with a \`set\` of the \`size\` it gives, an element \`far\` from the rest with \`place\` \`beside\` one of them. A line that crosses an element is one that skips or goes back: delete it with \`"force": true\`, and give its way an end of its own or put it into words. Then call \`pages_render\` with a \`viewport\` of 1500 by 900, and look at the board as a person would.`;
