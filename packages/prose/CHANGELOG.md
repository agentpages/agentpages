# @agentpages/prose

## 0.1.0

### Minor Changes

- d486130: No word is lost when people move, undo and delete one block at once. What is said of letters written again names the copy they replace, only the Store chooses among copies, and a person who deletes a letter that they see twice deletes every copy of it. Two blocks that briefly have one id keep all their words when they are moved together.
- de64780: A document tab exports to Markdown and Word, and a Word file imports as a new tab, through `pages_export` and `doc_import` in the Store.
- 72d1db0: Add `createDocSession`: a Yjs document that is kept equal to the Store's while people type in it, over a bad network too. `@agentpages/prose` exports the names that a document is kept under. `@agentpages/protocol` exports `utf8Length`.
- d486130: Tables in documents. An agent writes and reads them as pipe tables, names a row, a column or a cell with `row` and `col` beside `blocks`, and sets alignment, fill, column widths, the header row and merged cells. A person edits them in the editor. The Store squares a table that two people changed at once.
  
  In the text a table is markers: one before the table, each row and each cell, and one at its end.
- de64780: Add tabs, chips and versions to documents. `doc_edit` and `doc_read` take a `tab`; `doc_read` takes a `revision` and the views `since` and `tabs`; a quote takes `all`. Markdown has chips of dates, people, choices and tabs, named by the collections `tabs`, `enums` and `people`. The editor lists the tabs, shows chips with their menus, and restores earlier versions. `createDocSession` takes the tab it keeps.
- 7d78be1: Agents edit and read documents with `doc_edit` and `doc_read`. `proseModel` keeps the text of a document as Yjs updates, which a Store merges without losing words. `pages_publish` may leave out `typeVersion`, and an error may carry `code` and `current`.
- 4dd400d: Visuals in documents. Code in `chart`, `svg`, `csv`, `latex`, `mermaid` and `markdown` is drawn; a picture is `![alt](file:<id> "caption")`, with `alt`, `caption`, `width` and `align` set by `set`. The Store refuses an agent's visual that would not be drawn (`visual_invalid`). The editor highlights code, draws charts and drawings, lets a person reword a drawing's labels and paste, drop, size and caption pictures, and loads KaTeX, Mermaid or marked from one origin, pinned by hash, only when a document needs one. Whoever hosts documents names that origin with `docType(html, { scriptsOrigin })`; `open` rejects a type whose sources its policy would leave out.
  
  Pages in documents: `::page{url="…"}` shows another page in its own sandboxed frame, opened by the reader as themselves. An agent writes `::page{id=…}` for a page it owns, which the Store writes as its link (`page_none` otherwise). Hosts given `open` advertise `frames`; the client has `frames.open`; a page lets the frame origin it is opened `within` frame it.
  
  `pages_render` takes `block: { id, crop? }` and shows one block alone, as large as fits in `viewport`: a picture, a part of it, or one visual. A `Renderer` gets `block` in its job, says the `size` of its picture, and answers `no-block` when the page shows none. A render opens the pages that its page shows in frames when their link is shared. A person zooms a picture to its own size.
- 7d78be1: Harden live documents. A merge refuses an update that writes as a Store, reaches a clock beyond 2^32, holds content a document has not, or puts an item where its neighbours are not. Blocks are at most 23 deep. Letters that are written again are named in a map beside the text, and the Store leaves each such letter once. Folded documents are kept, so a keystroke costs what its update holds, and a read of thousands of blocks prints plain blocks directly. A find needs a letter, and deleting all the words of a block needs its guard. A person keeps their letters when the document is deleted, made again or restored. `maxLiveBytes` is 32 MiB.
  
  `DocPorts` has `maxUpdateBytes`. What a person wrote offline is saved in updates of at most that size. A page that is read again keeps its Yjs document, so undo reaches back past it, and a save whose outcome is unknown is always tried again.
- 7d78be1: A live `prose` document is one Yjs `Text`, in which a marker ends each block, in place of an `XmlFragment` of elements. A split inserts a marker and a join deletes one, so no letter is copied; `split` and its repairs are gone. Letters that undo, redo or a restore write again are named in a map, `again`, and the Store leaves one of each.
  
  `@agentpages/doc` binds its editor to the text itself, and no longer depends on `@tiptap/y-tiptap` or `y-protocols`.
  
  `LiveChange` has no `state`: a Store measures a state at a checkpoint, or when the bytes it keeps pass `maxLiveBytes`. A delete of a live document is an edit of its one state, so the document keeps its Yjs identity for as long as its page.
- d486130: A move larger than the Store takes at once, and its undo and redo, never leave a letter out of the document between two saves, also when the connection drops there and others go on writing. A block that is too large to move is not moved, and the person is told.
  
  `tooLargeOf` takes the place of `canWrite`, and says whether a block or a row is too large. `sayRedone` takes the changes that the same undo takes back next, and the most bytes of one change. `undoneNow` says what an undo is to take back once others have moved what it wrote.
  
  An undo of typing takes the words out wherever someone else has moved their block, and an undo of a move leaves a block where someone else has put it since.
- d486130: A live model is told the largest update of its Store with each edit: `edit(document, { edit, maxUpdateBytes })`. The document model refuses an edit that makes a row of a table larger than that, with the code `row_too_large`. What a block says beside its text, such as the caption of a picture, is refused with `block_too_large`, and an editor does not write what would not fit.
- 20dd03e: A large suggestion that is saved in several updates is suggested in each of them, so one that is cut off is a smaller suggestion and never words that look accepted. A decision is one update: the editor tells a person, and an agent is refused with the code `decision_too_large`, when it would be larger than the Store takes. An undo is saved together with what it says of the letters it brings back.
  
  A long block with styled, commented or suggested words is read whole. Reading one failed when it had some thousands of words.
- d486130: Letters no longer go or come twice when a table is changed that lost its first row or cell, or that has letters without a block, and when an edit that takes several saves moves what another person changes. `complete` takes the place of `namedCells`.
- 7d78be1: Nobody writes into a live document as someone else. A `LiveModel` has `writers`, which says under which names an update writes, and a Store refuses a name that another caller wrote under first with the code `writer_taken`. `prose` names the Yjs clients, and refuses letters where the document has others of the same client.
- 7d78be1: The editor and the Store write what changed through one writer, `stepWritten` and the writes of `@agentpages/prose`. A step is written from the positions it replaced, so what it left alone stays what it was to Yjs. Letters are grapheme clusters, so two emoji that share a half are never mixed. A change larger than `maxUpdateBytes` is written as several.
  
  A merge checks only what its update touched, so a letter costs no more in a long document, and it refuses a marker that no block has. A block whose `id` a person deletes gets another one.
  
  `@agentpages/prose` exports `differenceOf`, `stepWritten` and `readOr`. `markerAt`, `setAttrs`, `attributesOf` and `entriesOf` are no longer exported.
- cea05c3: An agent can put a refused call right from the refusal alone. The input of a tool is closed: a field it does not have, an empty list of ops, a blank text and an id that is not there are refused, where they were ignored before. Each refusal names every problem at once, by its path, with what came, what is allowed and the ids or the text there are now. An unknown tool, a malformed call and a Store that throws are failed tool results, and the text of one is its message in place of JSON.
- 7d78be1: Add the document model, without an engine: the ProseMirror `schema` of a flat list of blocks, `parseMarkdown` and `printMarkdown`, `hashOf` and `repairIds`, and what an agent does with a document: `read` and `edit`.
- de64780: Whoever can read a page can save a copy of it, in the formats of its type and as PDF. `agentpages/pages/download`, `files.download` in the client, answers with the file that `pages/export` would save and changes nothing. `agentpages/view/export` and the limit `exportTimeoutMs` are gone: the Store makes every file.
  
  Renders, exports as PDF and downloads wait in one queue of the Store, in which a page has one download at a time and downloads leave the last places to the others. So `Renderer.render` takes the job, and a renderer answers `busy` no more. A file names a person as the viewer who asks sees them. A Word file has the times of when its text last changed, which `DocExporting.at` says, so the same page gives the same bytes. A long document is printed as Markdown many times faster, unless most of its lines have signs to escape.
- 20dd03e: Comments on the words of a document and suggestions. Threads gain an anchor, the words that carry them, a count of changes, `to: "agent"` and reactions; `comments_start`, `comments_reopen` and `comments_react` are tools. `doc_edit` takes `suggest`, `detach` and the ops `accept` and `reject`. A host and a view tell each other of threads (section 4.7), and the editor comments, suggests, accepts and rejects. Comments, on words, blocks and cells, and suggestions are spans beside the text, which name their letters by their Yjs ids, so they stay on exactly those. A caret stays where it is when someone marks the words around it.
- d486130: Documents get underline, highlight and text colour, alignment, toggles, footnotes, a table of contents, and a font and width of their own. What stands in a line and is no word, such as the number of a footnote, is an atom: one embedded object of a closed list of kinds, which keeps to its place when people edit at once. A link names its letters by their ids, so it never spreads to other words. `doc_edit` gains the ops `move`, `set`, `format`, `split` and `join`. The editor gets a bubble over selected words, a handle and a menu for each block, a slash menu, a box for links and a menu of the page's style.
- d486130: A change of a table that is larger than the Store takes at once is saved row by row, with a whole table after every save, and one undo takes all of it back. Before, the Store refused it and the editor became read only. A row that is too large by itself is not written, and the person is told.
- 20dd03e: Suggestions that can be trusted. `merge` and `edit` of a `LiveModel` take who writes, as `by`, which the Store sets: an update that suggests in the name of someone else is refused with the code `not_author`. When two people accept and reject a suggestion at once, the decision that the Store has first stands for everyone, and the editor tells the other person. A row or a cell that someone brings back after a restore goes into its table.
  
  Who has another name since goes on with what they suggested. Who splits a block whose author takes back at once that it comes or goes is not refused. Letters that are said to be written again and read otherwise than those they name are refused, so nobody has words shown as somebody else's suggestion. Who undoes a decision so long after it that the Store cannot compare the words any more proposes them again in their own name. What a decision takes away goes also when somebody else moved its block meanwhile.
- 0a5eb9c: The words of slides are live text: people and agents who write in one element at once keep all that they wrote. What a run, an item or a cell looks like is in the text too, and documents refuse it.

### Patch Changes

- d486130: An edit by an agent leaves every footnote that stays in a block what it was, so one is not there twice when its block moves or is brought back meanwhile.
- 6f06509: When several people type at one place, what each of them types stays whole: a caret stays behind the letter it stands behind.
- de64780: `pages_export` makes a PDF of a page, or of a tab of a document, in a Store with a renderer, and the document's menu downloads one. A `RenderJob` may carry `print`, and `Picture.png` is now `data`. A paragraph of thousands of words can be read.
- 7d78be1: A merge of many letters that name no neighbour takes steps that grow with the letters, and no longer with their square.
- de64780: Words that no block holds yet stay the same words when they are joined to the block before them. A chip that a restore puts where another one stands is said to be itself. A chip in a block that becomes code reads as it is written.
- 0a5eb9c: One undo takes back every part of a change that is larger than the Store takes, however long the parts took to write.
- eaab7eb: Rows inserted as plain lines no longer count their bars to size the table they are read as. What they become is unchanged.
- 7d78be1: A merge takes what Yjs's undo writes: an item in a list that its own update made, or with its writer's own letters between the items it names. It refuses an item with letters of another client between them that its writer had.
- Updated dependencies [13f2b5f]
- Updated dependencies [1a992e7]
- Updated dependencies [7bf476b]
- Updated dependencies [c6b0820]
- Updated dependencies [47df6d8]
- Updated dependencies [85802cf]
- Updated dependencies [30daffb]
- Updated dependencies [0a5eb9c]
- Updated dependencies [de64780]
- Updated dependencies [72d1db0]
- Updated dependencies [d486130]
- Updated dependencies [de64780]
- Updated dependencies [7d78be1]
- Updated dependencies [4dd400d]
- Updated dependencies [7d78be1]
- Updated dependencies [7d78be1]
- Updated dependencies [cea05c3]
- Updated dependencies [cfcef83]
- Updated dependencies [93cc8d1]
- Updated dependencies [d486130]
- Updated dependencies [1d05fcd]
- Updated dependencies [7d78be1]
- Updated dependencies [7d78be1]
- Updated dependencies [1bc7d10]
- Updated dependencies [f50e48d]
- Updated dependencies [cea05c3]
- Updated dependencies [66c96e0]
- Updated dependencies [280557b]
- Updated dependencies [de64780]
- Updated dependencies [cea05c3]
- Updated dependencies [d293a76]
- Updated dependencies [20dd03e]
- Updated dependencies [d486130]
- Updated dependencies [0a5eb9c]
- Updated dependencies [0a5eb9c]
- Updated dependencies [465ef2f]
- Updated dependencies [3ab82cc]
- Updated dependencies [52c971a]
- Updated dependencies [7d78be1]
- Updated dependencies [f50e48d]
- Updated dependencies [20dd03e]
- Updated dependencies [0a5eb9c]
  - @agentpages/protocol@0.1.0
