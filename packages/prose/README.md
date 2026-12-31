# @agentpages/prose

The document model of [agentpages](../../README.md): functions on a plain [ProseMirror](https://prosemirror.net) document, and the model of live documents that a Store keeps as [Yjs](https://docs.yjs.dev) updates. It knows no Store or DOM.

```ts
import { edit, read, repairIds, schema } from "@agentpages/prose";

read(doc, { view: { kind: "outline" }, names });
const result = edit(doc, { ops: [{ op: "replace", target: { find: "Friday" }, content: { text: "Monday" } }], by: { id: "v1", name: "Ann" }, random: Math.random, names });
if ("transform" in result) save(result.transform, result.text, result.notices);
else refuse(result.refusal);
```

## The document

[schema.ts](src/model/schema.ts) is a flat list of blocks, valid in any order and at any depth. The deeper blocks right after an item, a quote or a footnote are in it. A list or a quote is the kind of each of its blocks, so wrapping and unwrapping is setting a kind. What is in a line and is no word, such as the number of a footnote, is an atom: an inline node here and an embed in Yjs, named by its `kind` with its fields beside it. It is no letter with a mark, since Yjs can move a mark to the letters beside it when people edit at once. A new kind is a node in the schema and a row in the spec. How the document looks is the attributes of its root, and a Yjs map `look` beside the text. Every block has an `id`; `repairIds(transform, random)` gives one to each block that lacks it, and another one to a block that repeats it. `h`, the hash of a block, covers the block and everything it holds. `hashOf(doc.children)` is the hash of a document.

## Markdown

`parseMarkdown(markdown)` never fails. What a document cannot hold becomes plain text and is named in `notices`. It differs from CommonMark on purpose: nothing is code for being indented, nothing is a heading for being underlined, and a list two spaces to the right of a number is in that item. `printMarkdown(blocks)` escapes only what would be read back as something else. To find that out it reads a block back, which takes long: [plain.ts](src/markdown/plain.ts) writes the blocks where nothing can be, as nearly all are, and must write what the printer would.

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
| Chips | `:date[2026-09-29]`, `:mention[me]`, `:pick[Done]{enum=status}`, `:tab[Budget]{id=t2}` |
| Table | GFM pipe table, `<br>` between the lines of a cell; widths, colours and merged cells on the line of its id |

What has no Markdown, alignment and the look of the document, is on the line of ids, as `align=center` or `font=serif`.

## Chips

A chip is one letter with the mark of what it names: a day, a person, a choice of a list, or a tab. Only the day is in the document. The rest is named by ids, and `names`, which the Store reads beside the text, says what they are called now. So a read prints a chip under its name now, or says `gone`, and a list renamed in one place renames every chip of it. A chip that an edit writes is settled after the ops, as links are: its names become ids, and one that names nothing becomes text with a notice.

## Reading

`read(doc, { view, names })` returns `text`. Before each block comes `@<id> <h>`.

| View | Returns |
|---|---|
| `outline` | `@root <h>`, and then one short line a block |
| `document` | The same with every block in full |
| `block` | One block and what it holds, or the section of a heading |
| `search` | One line a hit, numbered for `nth` |
| `since` | What changed after a revision, given the document then as `since`: changed blocks in full, `@gap` and `@gone` |
| `tabs` | The tabs of `names`, a line each |

## Editing

`edit(doc, { ops, by, random, names })` returns one `transform` for all ops, the changed blocks as lines, and notices of what was lost; or a `refusal`, and nothing is done.

- **Targets are in the document as it was before the first op.** An op that changes what another one changes is refused (`overlap`). Inserts in one place land in the order of their ops.
- **`all` is an op for each place.** A quote with `all` becomes the same op with `nth` for each place the words are.
- **`find` is forgiving.** It looks for the words as they are, then whatever the case, spaces and quotation marks, then read as Markdown. When it takes the last, a replacement `text` is read as Markdown too. Last, each chip reads as its label, and the quote becomes one of the letters it covers, with the `nth` that finds them.
- **`text` goes in line, `markdown` goes in blocks.** Inserted next to quoted words, `text` joins them and `markdown` comes before or after their block. In a replace, Markdown that is only words goes in line too.
- **A whole block holds what is under it.** Replacing or deleting an item takes its deeper items along. `end` of an item is the end of what it holds, and of a heading the end of its section.
- **Ids last.** A block that replaces another one takes its id. `move`, `set`, `split` (the first half) and `join` (the first block) keep ids.
- **References are settled after the ops.** A link to `#` and the words of a heading gets the heading's id. A new footnote gets an id. A footnote and its last number go together.

The codes of a refusal are in [refusal.ts](src/model/refusal.ts).

## Tables

A table is a block of rows of cells, and a cell holds paragraphs and lists. [grid.ts](src/model/tables/grid.ts) lays a table out as a browser does; [shape.ts](src/model/tables/shape.ts) inserts, removes, merges and splits rows and columns of the layout, for an agent's ops and a person's editor alike.

- **A table is markers in the text.** `table`, `row` and `cell` stand before what they hold and `end` after the last, so what people type in cells is letters like any others. [nested.ts](src/model/nested.ts) reads the text as nodes, and [pieces.ts](src/model/pieces.ts) takes nodes apart into what one marker is of.
- **Every cell names its column.** So a row and a column that two people add at once can be told apart: the row lacks a cell, it does not have one too many.
- **The Store squares a table after a merge** ([square.ts](src/model/tables/square.ts)): every place in one cell, overlapping merged cells shrunk, missing cells added, a column that someone removed while another added a row removed from that row too. An editor only names its own new cells (`complete`), so a repair is never made twice.
- **What changes in a table, and no more,** is written ([between.ts](src/edit/tables/between.ts)): rows by id, cells by column, so that typing in one cell merges with a column added elsewhere. Markers move around the texts that stay ([written.ts](src/model/written.ts)), and a text that goes to another cell is said in `again`.

## Review

[review](src/review) is comments and suggestions. Both are spans (see the engine below), so they stay with their letters through every act.

- **A thread is about a passage.** What is written between its letters, or in the place of some of them, is on it too; what is written beside it, or in a copy, is not. A thread on a block or a cell is a span of its marker. An edit of an agent that would remove every letter of a thread is refused unless an op names it in `detach`.
- **A suggestion is what its author proposed, and no more.** `ins` and `del` are on the letters that come and go, or on the marker of a block, a row or a cell. What has no place to be shown beside the old is said of the marker: `set` with what the block would become, and `move` with the block it would stand after.
- **Proposing** ([propose.ts](src/review/propose.ts)) takes a plain edit and makes it a suggestion: step by step where a step says which letters go ([strike.ts](src/review/strike.ts)), else by comparing the documents before and after it ([compare.ts](src/review/compare.ts)). What the author proposed before and removes goes at once.
- **Settling** ([settle.ts](src/review/settle.ts)) is for every other edit: what someone types inside a suggestion is no part of it, and a copy has neither comments nor suggestions.
- **Deciding** ([decide.ts](src/review/decide.ts)) takes the span from what stays by saying that it is over, which holds whatever other entries say, and says of what goes that it is gone ([decision.ts](src/model/decision.ts)). When the opposite of an earlier decision comes, the Store brings back what it took away and takes back what it says ([contested.ts](src/engine/contested.ts)), so the first one holds for everyone.
- **Nobody signs for someone else.** A Store names who writes, and the model refuses an update that suggests in another name ([authors.ts](src/engine/authors.ts)).

## Files

[convert](src/convert) turns a tab into Markdown or a Word file and a Word file into a tab, through [docx](https://www.npmjs.com/package/docx) and [mammoth](https://www.npmjs.com/package/mammoth). Each names in words what did not carry. A file has the document as it stands, without suggestions and comments ([standing.ts](src/convert/standing.ts)). `docx` stamps the time of day and draws names for links by chance: [settled.ts](src/convert/word/settled.ts) takes both out. An import keeps what a document has a home for: highlights, the nearest colour of coloured words, code in a code style or a monospace font, rules and lines under empty paragraphs as dividers, and boxes to tick as tasks. An import is Markdown that `edit` inserts into an empty document, so ids and footnotes are made as an agent's are. They run in the Store, never in an editor.

## Visuals

Code in the languages of `VISUAL_LANGUAGES` is drawn by an editor; [check.ts](src/visuals/check.ts) says why a source would not be. `edit` refuses an op that leaves a visual that would not be drawn, or a picture without `alt` (`visual_invalid`), so what an agent sends is drawn or not saved. A formula is checked by [KaTeX](https://katex.org), as the editor draws it. `edit` also returns the files that the pictures and charts it wrote show, and the Store refuses an edit whose file the page does not have. What a person types is not checked: their editor shows the last drawing that worked.

- **Charts** ([chart.ts](src/visuals/chart.ts)): a JSON spec, an empty line, and rows as comma-separated text ([csv.ts](src/visuals/csv.ts)), or a CSV file of the page.
- **Drawings** ([svg.ts](src/visuals/svg.ts)): read by a small XML reader of our own ([xml.ts](src/visuals/xml.ts)), the same in the Store and in the browser, and kept to an allow-list. A `<text>` with an `id` is a label, and the reader knows where its words are in the source.
- **Pictures** are `picture` blocks that name a file of the page.
- **Pages** are `embed` blocks that hold the link of another page, `PAGE_LINK`. The Store, not prose, turns an agent's `::page{id=…}` into one.

## The engine

`proseModel` is the `Model` of live documents named `prose`. `proseOf` makes others of the same format: each says what of it it has no use for, and what an agent asks of it. The words of a slide are one, in [`@agentpages/deck`](../deck/README.md). [The spec](../../spec/agentpages.md#61-the-prose-model) says what its bytes are: one Yjs text, in which a marker ends each block ([flat.ts](src/model/flat.ts)). A split inserts a marker and a join deletes one, for an agent as for a person, so neither copies a letter. A move to another place must: Yjs moves no letters. What one person types at the end of a block stays in it while another adds a block after it, and what one types where another removes a block begins the block after.

- **The reader never writes.** What it cannot read is an error. The editor's binding reads with the same code.
- **Blocks are matched by id.** So an edit of one block leaves every other alone, and a block that is reworded keeps the letters that stay.
- **Letters always have a block.** Letters that no marker of a block of text ends get one, with a notice.
- **Marks that must not slip.** Yjs can carry an attribute of letters over to others, or drop it, when people write and delete at once. That is a blemish for bold and a fault for a link, so a link, a comment and a suggestion are spans: entries of the map `spans` that name their letters and markers by their ids ([spans.ts](src/model/spans.ts)). A span of letters is a mark to ProseMirror and that of a marker is in the attribute `spans` of its node; every read adds them. Once a change is written, the blocks it touched are compared with what the spans say, and only the difference is written ([cover.ts](src/model/cover.ts)). Two people who each unlink a part of one link at once may leave one of the parts linked. A new kind is a mark in the schema, a name in `SPAN_NAMES` and a row in the spec.
- **One of each letter.** Yjs's undo and redo, and a restore, write new letters for those they bring back, and so does a move ([moved.ts](src/model/moved.ts)) for those it takes along. Letters here are atoms and markers too, so a block that two people move is there once. A step that takes whole blocks out, or puts them in, is written as just that, and a block that one change takes out and puts in again has moved, whoever wrote the step. A move larger than the Store takes at once writes all that comes before anything goes ([moving.ts](src/model/moving.ts)), and its undo brings all back before anything goes, so no letter is ever in neither place. Their writer says in the map `again` which copies they replace, once and beside the text, where no format or place can change it ([again.ts](src/model/again.ts), [redone.ts](src/model/redone.ts)), and the first of those is the letter ([roots.ts](src/model/roots.ts)). The Store leaves one copy of each, and a delete takes every copy ([copies.ts](src/model/copies.ts)). An undo does so for what its person typed, and leaves alone what others have moved since ([standing.ts](src/model/standing.ts)).
- **Folds are kept.** [cache.ts](src/engine/cache.ts) keeps the last eight documents folded, keyed by session and last part: the parts of a revision never change, so a keystroke costs what its update holds, in any process.
- **The Store's Yjs client** comes from the session of the document, and is beyond 2^32, where no editor chooses its own. An update that writes as a Store, or reaches a clock beyond 2^32, is refused: the first would clash with what the Store writes next, and the second would push clocks past what a number holds exactly.
