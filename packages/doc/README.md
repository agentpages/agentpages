# @agentpages/doc

The document type of the [agentpages protocol](../../spec/agentpages.md), and its editor.

## The type

```ts
import { docType } from "@agentpages/doc";

const { typeId, title, description, guides, collections, exports, content } = docType(html, { scriptsOrigin: "https://cdn.jsdelivr.net" });
```

`docType` is the input of `types_publish` without its `opId` and `baseVersion`. A page of the type has one live collection, `body`, under the model of [@agentpages/prose](../prose/README.md), with a document for each tab. Beside it, `tabs`, `enums` and `people` hold the tabs, the lists of choices of dropdowns, and the names of those who opened the page. [guides](src/type/guides) holds what `types_guide` teaches an agent of documents, a file for each topic. A topic that names a refusal's `code` in backquotes is the `topic` of that refusal.

`scriptsOrigin` is the one origin that documents load code from: the policy of the type allows it, and the view is told it in the page. To run your own, serve the files of [scripts.ts](src/dom/visuals/scripts.ts) there at the same paths, with `Access-Control-Allow-Origin`, since each is pinned by its hash. It is outside the domain of the deployment, where no page may load code from.

## The session

```ts
const session = createDocSession({ state, timers, access: capability.access }, "main");
const stop = session.watch((body, status) => show(body, status));
```

`createDocSession` keeps a [Yjs](https://yjs.dev) document of one tab equal to the Store's, and saves every change made in it. It has no DOM. `body` is the text that holds the blocks; it is null until the document was read, and another one once the document was deleted and read again.

- **Saving.** Changes are gathered for 250 ms and saved one update at a time: what is made meanwhile is merged into the next, up to the `maxUpdateBytes` of `state.limits` in each. A change that is larger is written as several, and one undo takes all of them back. What an undo says of the letters it brings back goes in the same save as they do. A row of a table, or a block that moves, that is too large by itself is not written, nor is a decision on suggestions that is, and the person is told. `flush()` saves at once.
- **Reading again.** After a resync, or a save that does not fit or whose outcome is unknown, what the Store has goes into the copy, so undo still works. The copy keeps what was deleted (`gc: false`): Yjs would collect items that an undo step still leads to. The copy is made anew, with what the Store does not have yet, when the Store no longer has the rest of it. A delete is an edit like any other: what the person typed and the Store did not have yet stays.
- **Read only.** With the `access` `"read"` from the start. After `Forbidden`, `NotFound` or `LimitExceeded`, once the view is torn down, or when the same update does not fit twice, nothing more is saved, and the person's text stays on the screen.
- **Holding.** Between `hold()` and the cancel it returns, what others write waits.

## The editor

```ts
const editor = mountDocEditor(element, { state, timers, random, access, scriptsOrigin, openLink, identity, files, frames, first: "main" });
```

`mountDocEditor` makes a session of the open tab and fills an element with a [ProseMirror](https://prosemirror.net) editor of it, the tabs, a status line and the versions. `mountDocView` does so once the [client](../client/README.md) is connected. The build puts that, with [view.css](browser/view.css), [menus.css](browser/menus.css), [tables.css](browser/tables.css), [beside.css](browser/beside.css) and [visuals.css](browser/visuals.css), into the one file `@agentpages/doc/view.html`, the `html` of `docType`. It runs under the default policy of MCP Apps, and loads nothing but the library that draws a formula, a diagram or a Markdown exhibit, from `scriptsOrigin`, the first time a document has one, pinned by its hash ([scripts.ts](src/dom/visuals/scripts.ts)).

- **Keys.** Tab and Shift-Tab put items into others and take them out. Enter on an empty item, or after an empty line at the end of code, leaves it. Backspace at the start of a block makes it a paragraph. Mod-Enter ticks a task. Mod-Alt-1 to 6 make headings, and Mod-Shift-7, 8 and 9 lists. Mod-U underlines, Mod-Shift-H highlights, Mod-K links, Mod-Shift-L, E and R align, Shift-Alt-Up and Down move blocks, Mod-D duplicates them. Mod-/ opens the menu of a block and Alt-F10 the bubble. Escape leaves the editor, so that Tab goes on.
- **Markdown.** `#` to `######`, `-`, `1.`, `[ ]` and `>` with a space, three backticks and three dashes, at the start of a paragraph; signs around words; an address before a space. Backspace right after takes a block back.
- **Pasting.** ProseMirror's parser reads the HTML, with rules of its own in [parser.ts](src/dom/paste/parser.ts). It does not collapse the spaces of a page, so [html.ts](src/dom/paste/html.ts) does that first. An address is pasted as a link, and lines with tabs from a spreadsheet as a table.
- **Menus.** [menus](src/dom/menus) are plain DOM beside the editor: a bubble over selected words, a handle at the start of the block under the pointer (or of the caret, on a phone) to drag it by or open its menu, a slash menu of what to insert, a box for the link at the caret, and the page's style. A menu takes a key before the editor does. Arrow keys go from button to button, and Escape goes back.
- **Structure.** [structure](src/dom/structure) numbers footnotes and keeps tables of contents current with decorations, and keeps which toggles are open, which is the reader's own and is never saved. The caret opens a toggle it goes into.
- **Links.** A click opens a link of a read-only document, through `openLink`. While editing it places the cursor, and ⌘-click or Ctrl-click opens the link. The link's title says which. A link to a heading goes to it.
- **Tables.** [tables](src/dom/tables) shows a table in a box that scrolls sideways, with the widths of its columns. Tab and Shift-Tab go from cell to cell, and Tab in the last one adds a row. A selection across cells selects the cells, as [prosemirror-tables](https://github.com/ProseMirror/prosemirror-tables) does, without the repair it makes of tables: the Store makes that. Grips above the column and before the row of the caret open their menus; bars at the edges add a column or a row; a border is dragged to make a column wider.
- **Review.** [review](src/dom/review) shows the words, the blocks and the cells of the open threads the host names (section 4.8 of the spec), and opens the tab of the one that is chosen. Once the host shows threads, Mod-Alt-M comments on the selected words or block, or the cell of the caret, as do the bubble and the menus of a block, a row and a column: so a picture, a chart or an empty block can have a thread too. Suggesting, from the bar above the document, turns what a signed-in person does into a suggestion of theirs before it is applied ([suggesting.ts](src/dom/review/suggesting.ts)); styles of words and the look of the page change at once. A card at the caret accepts, rejects or withdraws a suggestion, and the bar all of them.
- **Lists.** Blocks are siblings on the screen, so [depths.ts](src/dom/depths.ts) makes the CSS that indents and counts them.
- **Tabs.** [shelf](src/shelf) follows `tabs`, `enums` and `people`, and puts the reader's own name in `people`. [tabs](src/dom/tabs) lists the tabs beside the text, or above it on a phone, after it in the order of keys: a tab is added, renamed by a double click, dragged, moved and nested from its menu, and deleted with a while to undo it. Its text stays in `body`, so undo brings it back whole. Another tab is another session. `mountDocView` opens the tab that the fragment of its address names.
- **Chips.** A chip is an atom of the text. [chips](src/dom/chips) shows each under the names there are now, with decorations, and opens a menu when one is pressed: a day to pick, people, the choices of the list and their names and colours, or the tab to open. The slash menu inserts them.
- **Files.** The page's style menu downloads the open tab as Markdown, Word or PDF, through `agentpages/pages/download`, and imports a Word file as a new tab, through `agentpages/doc/import`. A toast says what did not carry, or why the Store makes no such file. A viewer who may only read finds the downloads alone in the menu.
- **Versions.** [history](src/dom/history) lists the revisions of the open tab, one version for each run of one author with no ten minutes between, shows the tab as one left it, and restores it with `ifRevision`, so a tab that changed since is not overwritten.
- **Visuals.** [visuals](src/dom/visuals) shows code with a picker of its language and highlighted words, and draws code in a visual language above its source, which shows while the caret is in it. A chart is drawn as SVG in the colours of the theme, with each mark saying its row and value, and its rows in a table to open. A drawing is built element by element from what prose read, its ids made its own, and a label is reworded in a box over it. A picture is pasted, dropped or picked, stored as a file of the page, and sized, aligned and captioned from a bar. Another page is shown in a sandboxed frame under its title and access, or says plainly why it is not; a person pastes its link after a slash, told that this shares the link.
- **Writing together.** [live](src/dom/live) binds the editor to the Yjs text. Each step of the person is written as what it changed in the blocks it touched ([steps.ts](../prose/src/model/steps.ts)), and a change larger than the Store takes is written as several. What others change is shown as the letters and marks that differ in the blocks it touched, so the caret keeps its place ([binding.ts](src/dom/live/binding.ts), [words.ts](src/dom/live/words.ts)). Blocks that the person moves, with the keys, the handle or a drop, are written where they go as the same letters and marker ([moved.ts](../prose/src/model/moved.ts)), and the caret goes with a block that others move. A link is kept beside the text, so a change of those entries draws the document again where it differs. New blocks get ids, and undo takes back only what the person did. A thread on a block stays on it by its id, whichever marker an undo, a restore or a merge leaves it ([homes.ts](../prose/src/model/homes.ts)). A block that the editor does not know is left as it is, and pauses the typing.
