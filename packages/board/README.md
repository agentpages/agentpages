# @agentpages/board

The model of whiteboards of [agentpages](../../README.md): what is on a board and where, as a live document of [things](../things). It knows no Store and no DOM. [The spec](../../spec/agentpages.md#64-the-board-model) says what its bytes are.

| Folder | Holds |
|---|---|
| [elements](src/elements) | The kinds of elements, their properties, what each property may be, and what an element is where nothing is written |
| [geometry](src/geometry) | Boxes, where lines end, pen strokes and scaling |
| [plan](src/plan) | How an agent's [board ops](../../spec/agentpages.md#59-boards) become edits of things |
| [layout](src/layout) | Where an edit puts elements |
| [findings](src/findings) | Geometry and text checks on the elements an edit touches |
| [text](src/text) | The lines of reads and edit answers |
| [guides](src/guides) | What an agent reads before it draws, by topic |
| [document](src/document) | A board as it reads, and the live document that holds it |

`createBoardDocument({ maxElements })` returns a `model` for a Store, and `edit(yjs, { ops, random })` for whoever has a copy of the document.

`readBoard(yjs)` gives every element that is there, in the order they are painted. `followBoard(yjs, to)` gives the same at once and after every change, with what changed. It reads only that from the document. `undoBoard(yjs)` undoes and redoes what the viewer of that copy did, and nothing of others. `boxesOf(board)` gives the box of each, `lineEnds(line, board)` where a line begins and ends, and `wordRoom(element)` how much room words have in an element.
