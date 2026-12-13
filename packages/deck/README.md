# @agentpages/deck

The model of slides of [agentpages](../../README.md): what a slide and a theme hold, and how the edits of several people to them merge. It knows no Store and no DOM. [The spec](../../spec/agentpages.md#62-the-deck-and-slide-models) says what its bytes are.

| Folder | Holds |
|---|---|
| [properties](src/properties) | Every property of a look ([styles.ts](src/properties/styles.ts)) and every attribute ([attributes.ts](src/properties/attributes.ts)), each with a rule: what it may be, and the same in words |
| [elements](src/elements) | The kinds of elements, and which attributes each has |
| [theme](src/theme) | Colours, fonts and shared looks |
| [html](src/html) | A slide as an agent writes it: HTML and CSS in, the model out, and back |
| [things](src/things) | What has an id, a kind and a place: their order, what stands in what, and their hashes |
| [entries](src/entries) | What a document holds, as plain maps |
| [edit](src/edit) | The ops, which an agent's edit and an editor share, and what they refuse |
| [live](src/live) | What a Store asks: which updates may merge, and what a merge leaves to mend |
| [slide](src/slide), [deck](src/deck) | The two kinds of documents, each a layout and how it reads |

`createSlideDocument({ maxElements })` and `createDeckDocument({ maxSlides, maxStyles })` each return a `model` for a Store, and `edit(yjs, { ops, random })` for whoever has a copy of the document. `readSlide(yjs)` and `readDeck(yjs)` say what is in one. An edit is one Yjs transaction, so a Yjs undo takes it back whole. `thingOf(element)` is an element as an `insert` takes it, and `thingsFrom(value)` reads such things from what came from elsewhere, as a clipboard.

`styleFault(name, value)`, `elementFault(kind, [name, value])` and `slideFault(name, value)` return nothing for what can be stored. Otherwise they say what was received and what is allowed, which `faultMessage` puts in words. A new property is a new line of one table.
