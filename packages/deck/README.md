# @agentpages/deck

The model of slides of [agentpages](../../README.md): what a slide and a theme hold, as live documents of [things](../things). It knows no Store and no DOM. [The spec](../../spec/agentpages.md#62-the-models-of-a-deck) says what its bytes are.

| Folder | Holds |
|---|---|
| [properties](src/properties) | Every property of a look ([styles.ts](src/properties/styles.ts)) and every attribute ([attributes.ts](src/properties/attributes.ts)), each with a rule: what it may be, and the same in words |
| [elements](src/elements) | The kinds of elements, and which attributes each has |
| [theme](src/theme) | Colours, fonts and shared looks |
| [html](src/html) | A slide as an agent writes it: HTML and CSS in, the model out, and back |
| [words](src/words) | What an element says and the notes of a slide, as text of [prose](../prose): what of it a slide has, and how words, items and rows are written as blocks and read back |
| [tools](src/tools) | What `deck_edit` and `deck_read` do to a whole deck: each op, each view, and the text an agent reads |
| [guides](src/guides) | What an agent reads before it makes a deck, by topic |
| [slide](src/slide), [deck](src/deck) | Two kinds of documents, each a layout and how it reads |

`createSlideDocument({ maxElements })` and `createDeckDocument({ maxSlides, maxStyles })` each return a `model` for a Store, and `edit(yjs, { ops, random })` for whoever has a copy of the document. `readSlide(yjs)` and `readDeck(yjs)` say what is in one. An edit is one Yjs transaction. `undoDeck(yjs)` and `undoSlide(yjs)` take back the edits of one viewer, each whole, and leave what others wrote since. `thingOf(element)` is an element as an `insert` takes it, and `thingsFrom(value)` reads such things from what came from elsewhere, as a clipboard.

`wordsModel` is the model of what an element says, for a Store. `writeWords(yjs, { form, random })` makes a copy of such a document say something, and writes only what differs. `readWords(yjs)` reads it, and `wordsOn(held, slide)` says what each element of a slide holds.

`createDeckEditor({ deck, slide })` takes both and is the `decks` port of a Store. It turns ops into one edit for each document they touch, which the models plan again on what is stored, and writes none itself.

`styleFault(name, value)`, `elementFault(kind, [name, value])` and `slideFault(name, value)` return nothing for what can be stored. Otherwise they say what was received and what is allowed, which `faultMessage` puts in words. A new property is a new line of one table.
