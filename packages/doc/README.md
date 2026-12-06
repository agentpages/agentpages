# @agentpages/doc

The document type of the [agentpages protocol](../../spec/agentpages.md), and the model of its editor. The editor itself is not built yet.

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
