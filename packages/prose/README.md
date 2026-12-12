# @agentpages/prose

The document model of [agentpages](../../README.md): functions on a plain [ProseMirror](https://prosemirror.net) document, and the model of live documents that a Store keeps as [Yjs](https://docs.yjs.dev) updates. It knows no Store or DOM.

```ts
import { edit, read, repairIds, schema } from "@agentpages/prose";

read(doc, { kind: "outline" });
const result = edit(doc, { ops: [{ op: "replace", target: { find: "Friday" }, content: { text: "Monday" } }], random: Math.random });
if ("transform" in result) save(result.transform, result.text, result.notices);
else refuse(result.refusal);
```

## The document

[schema.ts](src/model/schema.ts) is a flat list of blocks, valid in any order and at any depth. The deeper blocks right after an item, a quote or a footnote are in it. A list or a quote is the kind of each of its blocks, so wrapping and unwrapping is setting a kind. What is in a line and is no word, such as the number of a footnote, is an atom: an inline node here and an embed in Yjs, named by its `kind` with its fields beside it. It is no letter with a mark, since Yjs can move a mark to the letters beside it when people edit at once. A new kind is a node in the schema and a row in the spec. How the document looks is the attributes of its root, and a Yjs map `look` beside the text. Every block has an `id`; `repairIds(transform, random)` gives one to each block that lacks it, and another one to a block that repeats it. `h`, the hash of a block, covers the block and everything it holds. `hashOf(doc.children)` is the hash of a document.

## Markdown

`parseMarkdown(markdown)` never fails. What a document cannot hold becomes plain text and is named in `notices`. It differs from CommonMark on purpose: nothing is code for being indented, nothing is a heading for being underlined, and a list two spaces to the right of a number is in that item. `printMarkdown(blocks)` escapes only what would be read back as something else.

| Component | Markdown |
|---|---|
| Headings, paragraphs, quotes, dividers, code, links | CommonMark |
| Tasks, strike, bare addresses | GFM |
| Line break | `\` at the end of a line, or `<br>` |
| Underline, highlight, text colour | `<u>`, `<mark color="green">`, `<font color="red">` |
| Toggle | `<details><summary>…</summary>` and what it hides |
| Footnote | `[^k3f9a]` and `[^k3f9a]: …`, named by the id of the note's block |
| Table of contents | `::toc` |
| Pending block | `::pending[Risks: what could slip]` |

What has no Markdown, alignment and the look of the document, is on the line of ids, as `align=center` or `font=serif`.

## Reading

`read(doc, view)` returns `text`. Before each block comes `@<id> <h>`.

| View | Returns |
|---|---|
| `outline` | `@root <h>`, and then one short line a block |
| `document` | The same with every block in full |
| `block` | One block and what it holds, or the section of a heading |
| `search` | One line a hit, numbered for `nth` |

## Editing

`edit(doc, { ops, random })` returns one `transform` for all ops, the changed blocks as lines, and notices of what was lost; or a `refusal`, and nothing is done.

- **Targets are in the document as it was before the first op.** An op that changes what another one changes is refused (`overlap`). Inserts in one place land in the order of their ops.
- **`find` is forgiving.** It looks for the words as they are, then whatever the case, spaces and quotation marks, then read as Markdown. When it takes the last, a replacement `text` is read as Markdown too.
- **`text` goes in line, `markdown` goes in blocks.** Inserted next to quoted words, `text` joins them and `markdown` comes before or after their block. In a replace, Markdown that is only words goes in line too.
- **A whole block holds what is under it.** Replacing or deleting an item takes its deeper items along. `end` of an item is the end of what it holds, and of a heading the end of its section.
- **Ids last.** A block that replaces another one takes its id. `move`, `set`, `split` (the first half) and `join` (the first block) keep ids.
- **References are settled after the ops.** A link to `#` and the words of a heading gets the heading's id. A new footnote gets an id. A footnote and its last number go together.

The codes of a refusal are in [refusal.ts](src/model/refusal.ts).

## The engine

`proseModel` is the `Model` of live documents named `prose`. [The spec](../../spec/agentpages.md#61-the-prose-model) says what its bytes are: one Yjs text, in which a marker ends each block ([flat.ts](src/model/flat.ts)). A split inserts a marker and a join deletes one, for an agent as for a person, so neither copies a letter. A move to another place must: Yjs moves no letters. What one person types at the end of a block stays in it while another adds a block after it, and what one types where another removes a block begins the block after.

- **The reader never writes.** What it cannot read is an error. The editor's binding reads with the same code.
- **Blocks are matched by id.** So an edit of one block leaves every other alone, and a block that is reworded keeps the letters that stay.
- **Letters always have a block.** Letters that no marker of a block of text ends get one, with a notice.
- **Marks that must not slip.** Yjs can carry an attribute of letters over to others, or drop it, when people write and delete at once. That is a blemish for bold and a fault for a link, so a link is a span: an entry of the map `spans` that names its letters by their ids ([spans.ts](src/model/spans.ts)). It is a mark to ProseMirror, which every read adds to the letters. Once a change is written, the blocks it touched are compared with what the spans say, and only the difference is written ([cover.ts](src/model/cover.ts)). Two people who each unlink a part of one link at once may leave one of the parts linked. A new kind is a mark in the schema, a name in `SPAN_NAMES` and a row in the spec.
- **One of each letter.** Yjs's undo and redo, and a restore, write new letters for those they bring back, and so does a move ([moved.ts](src/model/moved.ts)) for those it takes along. Letters here are atoms and markers too, so a block that two people move is there once. A step that takes whole blocks out, or puts them in, is written as just that, and a block that one change takes out and puts in again has moved, whoever wrote the step. Their writer says in the map `again` which copies they replace, once and beside the text, where no format or place can change it ([again.ts](src/model/again.ts), [redone.ts](src/model/redone.ts)), and the first of those is the letter ([roots.ts](src/model/roots.ts)). The Store leaves one copy of each, and a delete takes every copy ([copies.ts](src/model/copies.ts)).
- **Folds are kept.** [cache.ts](src/engine/cache.ts) keeps the last eight documents folded, keyed by session and last part: the parts of a revision never change, so a keystroke costs what its update holds, in any process.
- **The Store's Yjs client** comes from the session of the document, and is beyond 2^32, where no editor chooses its own. An update that writes as a Store, or reaches a clock beyond 2^32, is refused: the first would clash with what the Store writes next, and the second would push clocks past what a number holds exactly.
