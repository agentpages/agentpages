# @agentpages/things

What the live documents of [agentpages](../../README.md) that hold things share, such as the elements of a slide: ids, kinds, places and properties, and how the edits of several people to them merge. It knows no kind of thing, no Store and no DOM. [The spec](../../spec/agentpages.md#62-the-deck-and-slide-models) says what its bytes are.

| Folder | Holds |
|---|---|
| [properties](src/properties) | Rules: what a property may be, and the same in words. What is wrong with one, and which of those held are right |
| [things](src/things) | What has an id, a kind and a place: their order, what stands in what, and their hashes |
| [entries](src/entries) | What a document holds, as plain maps |
| [edit](src/edit) | The ops, which an agent's edit and an editor share, and what they refuse |
| [live](src/live) | What a Store asks: which updates may merge, what a merge leaves to mend, and what of it shows nowhere |

`liveThings(layout, { read, plan })` returns a `model` for a Store, and `edit(yjs, { ops, random })` for whoever has a copy of the document. The layout says which roots a document has, and which kinds of things each holds. `read` says what an agent sees of it. `plan` makes ops of what an agent asks for, and says what it is told after them: `opsFrom` when it asks in ops.

`undoIn(yjs, roots)` undoes and redoes what one viewer wrote to their copy, a transaction at a time, and leaves what others wrote since. `undoes` and `redoes` number the step that is next, so that steps over several documents can be kept in order, and `forgetUndone` is for a step that was made in another one.
