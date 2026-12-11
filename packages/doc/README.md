# @agentpages/doc

The document type of the [agentpages protocol](../../spec/agentpages.md), and its editor.

## The type

```ts
import { docType } from "@agentpages/doc";

const { typeId, title, description, instructions, collections, exports, content } = docType(html);
```

`docType(html)` is the input of `types_publish` without its `opId` and `baseVersion`. A page of the type is one tree collection, `blocks`. [block-schema.ts](src/type/block-schema.ts) says what a block is, and [instructions.ts](src/type/instructions.ts) tells an agent how to write one.

## The model

In the editor a page is a flat [ProseMirror](https://prosemirror.net) document of `schema`: every block is a top-level node with an `id`, a `depth` and an `index`. A block is nested under the nearest one before it that is less deep.

| Function | What it does |
|---|---|
| `docOf(documents)` | The ProseMirror document of every block of a page |
| `nodeOf(document, depth)` | The node of one block |
| `blocksOf(doc)` | The blocks of a ProseMirror document, a parent before its children |
| `settle(edit, { before, ids, random })` | Ends an edit: gives new blocks an id and an index, and every block a place in the tree |
| `editsBetween(before, after)` | The blocks an edit put and those it removed |

```ts
const before = docOf(documents);
const edit = new Transform(before).split(5);
settle(edit, { before, ids, random });
const { put, removed } = editsBetween(before, edit.doc);
```

- **Every edit is settled before its blocks are read.** `settle` adds one step at most, which sets attributes of blocks and moves no position, so a cursor stays where it is. It fits a ProseMirror plugin's `appendTransaction`.
- **Nothing is lost.** `docOf` throws when a document is not a block, or when the documents are not one tree. Compare documents with `editsBetween`, not nodes: deleting a block changes the parent of blocks whose nodes stay as they are.
- **Reading is no edit.** Neighbouring spans with the same marks become one, which `editsBetween` does not count.
- **As few blocks change as possible.** A block that moves is the only one to get a new index, unless siblings share one.
- **A link cannot run script.** It starts with `https://`, `http://` or `mailto:`. The Store refuses a block with any other, and the editor's `schema` throws on one.

## The session

```ts
const session = createDocSession({ state, limits: { ...capability.state, ...capability.limits }, access: capability.access, timers, ids, random, plugins });
const stop = session.watch((editor, status) => view.updateState(editor));
session.dispatch(transaction);
```

`createDocSession` keeps a ProseMirror `EditorState` in step with the Store, while a person types and others write the same page. It has no DOM. It saves every 300 ms while there is something to save, or at once on `flush()`, one commit at a time, and a commit only once the last one is answered and has come back through the follower.

The editor always shows a three-way merge: what the Store has, with what the person has not saved. A block's text and its place are merged each on their own.

- **Both changed the text of a block:** the person's unsaved text stays, and they are told (`kept-yours`).
- **One deleted a block, the other wrote in it:** the text outlives the deletion, whoever wrote it. A block that was only moved goes.
- **A block's parent is gone, under the block itself, or too deep:** the block goes right after the nearest ancestor it can have.
- **The Store deleted a block along with one the person deleted (TREE-5):** the session puts it back when its own commit comes back to it.
- **Undo and redo** leave every block alone that another changed or deleted after the edit they are about, and never delete a block that the person neither made nor deleted.
- **The cursor** stays at its place in its block, wherever that goes. The person is told when the block goes (`removed-by-other`).

With the `access` `"read"` the session is read-only from the start. After a `Conflict` it reads the Store again and commits again, at most five times in a row. After `Forbidden`, `NotFound` or `Unauthenticated`, or once the view is torn down, it is read-only for good and keeps the person's text on the screen. When it still does not know whether a commit was made, it waits for the next sync. For any other failure it sends half as much until it finds the block the Store refuses, sets that block aside in `status.refused`, and saves the others. It tries the block again when it changes and at every sync. Deletions wait until no block is refused.

## The editor

```ts
const session = mountDocEditor(element, { state, limits, access, timers, ids, random, openLink });
```

`mountDocEditor` makes a session and fills an element with an editor of it and a status line. `mountDocView` does so once the [client](../client/README.md) is connected. The build puts that, with [view.css](browser/view.css), into the one file `@agentpages/doc/view.html`, the `html` of `docType`. It loads nothing and runs under the default policy of MCP Apps.

- **Keys.** Tab and Shift-Tab nest blocks. Enter on an empty list item, or after an empty line at the end of code, leaves it. Backspace at the start of a block makes it a paragraph. Escape leaves the editor, so that Tab goes on.
- **Markdown.** `#`, `##`, `###`, `-`, `*`, `1.` and `>` with a space, three backticks and three dashes, at the start of a paragraph. Backspace right after takes it back.
- **Pasting.** ProseMirror's parser reads the HTML, with rules of its own in [parser.ts](src/dom/paste/parser.ts). It cannot tell the cells of a table apart, and does not collapse the spaces of a page, so [html.ts](src/dom/paste/html.ts) does that first. An address is pasted as a link.
- **Links.** A click opens a link of a read-only document, through `openLink`. While editing it places the cursor, and ⌘-click or Ctrl-click opens the link. The link's title says which.
- **Leaving.** The editor saves at once when the page is hidden or left.
- **Lists.** Blocks are siblings on the screen, so [depths.ts](src/dom/depths.ts) makes the CSS that indents and counts them.
