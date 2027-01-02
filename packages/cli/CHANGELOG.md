# @agentpages/cli

## 0.1.0

### Minor Changes

- 3723252: Add the command `agentpages`, and `run`, which it calls. It serves a Store kept in a data directory, its MCP server and the shell to this computer. The package no longer exports `SESSION_SCHEME` and `SESSION_STORAGE_KEY`.
  
  `@agentpages/sqlite` loads on a Node without SQLite, and fails there when it opens a file.
- ba65f01: Add the packages `agentpages` and `@agentpages/doc`, as placeholders.
- c7762a9: Add `open(options)`: a Store, its MCP server and its host as one HTTP handler, with `tokenAuthenticator` for its one user.
- 7bf476b: Agents edit and read whiteboards with `board_edit` and `board_read`, which a Store that has the model `board` lists. The local server has it.
- a92705c: Add `agentpages mcp` to connect MCP clients over stdio, auto-starting the local server in the background, reading the saved token from `secrets.json`, and opening the browser signed in on first use.
- 85802cf: A PDF of a deck, with its notes or without, and a ZIP of the PNG of each slide. `export` and `download` with the `format` `pdf` print the slides that the view lays out, a page for each slide, with real text and links that work, and say what the file does not show. `notes: true` adds what is written beside each slide; the `format` `png` pictures each slide. A Store has `export` and `download` wherever it has files and state, so whoever may read a deck can download it from its view.
  
  A host asks a view with `agentpages/view/print` to lay its page out. `connect` takes the function that answers it, and `Mounted` has `print`. `ViewPrintParams` has `as`, `pdf` or `png`. The `print` of a `RenderJob` is `page` or a `SheetsFile`, and a `Picture` has the `printout`. `reasonOf` and `saveDownload` of the client say why a call failed and give a downloaded file to the person. The document that frames the page of a render has the global `printPage`.
- 30daffb: A deck as a PowerPoint file, for an agent with `pages_export` and for whoever reads it from its view. The type `slides` declares the format `pptx` in its `exports`, and the Store has the view make it in the renderer with the new `agentpages/view/export`. `ViewHandlers` and `Mounted` have `export`, a `RenderJob` has `export`, a `Picture` has the `losses` of the file the view made, and the document that frames the page of a render has the global `exportPage`. `pptxOf` takes the slides with what each holds, and `slide` gets the slide, not its id.
- 0a5eb9c: Agents edit and read decks with `deck_edit` and `deck_read`: slides and elements as HTML, many ops over many slides in one commit. A Store that has the models `deck` and `slide` takes a `DeckEditor` as the port `decks`, which `createDeckEditor` makes. `ToolInfo` names its `models` in place of one `model`.
  
  An edit that leaves something with a colour or a font that the theme does not have is refused as `token_none`. A restyle says which elements keep a look of their own, and which had a style that is gone.
  
  The theme of a deck holds `layouts`. `insert` takes `{ slides }`, slides made from layouts with the words for each, and `{ section }`. An op can name a section, and the `attrs` of a slide take `notes`.
  
  `deck_edit` takes quoted words (`find`), cells (`row`, `col`), `text` and the op `format`, in the terms of `doc_edit`. Rows and columns of a table are inserted as `<tr>` and deleted by number.
  
  `DECK_GUIDES` teaches an agent to make a deck that works in a room.
- 72d1db0: Add the editor of a document: `mountDocEditor`, `mountDocView`, and the file `@agentpages/doc/view.html`, which is the view of the type `doc`. The command `agentpages` publishes the type.
- de64780: `pages_export` makes a PDF of a page, or of a tab of a document, in a Store with a renderer, and the document's menu downloads one. A `RenderJob` may carry `print`, and `Picture.png` is now `data`. A paragraph of thousands of words can be read.
- 7d78be1: Agents edit and read documents with `doc_edit` and `doc_read`. `proseModel` keeps the text of a document as Yjs updates, which a Store merges without losing words. `pages_publish` may leave out `typeVersion`, and an error may carry `code` and `current`.
- 4dd400d: Visuals in documents. Code in `chart`, `svg`, `csv`, `latex`, `mermaid` and `markdown` is drawn; a picture is `![alt](file:<id> "caption")`, with `alt`, `caption`, `width` and `align` set by `set`. The Store refuses an agent's visual that would not be drawn (`visual_invalid`). The editor highlights code, draws charts and drawings, lets a person reword a drawing's labels and paste, drop, size and caption pictures, and loads KaTeX, Mermaid or marked from one origin, pinned by hash, only when a document needs one. Whoever hosts documents names that origin with `docType(html, { scriptsOrigin })`; `open` rejects a type whose sources its policy would leave out.
  
  Pages in documents: `::page{url="…"}` shows another page in its own sandboxed frame, opened by the reader as themselves. An agent writes `::page{id=…}` for a page it owns, which the Store writes as its link (`page_none` otherwise). Hosts given `open` advertise `frames`; the client has `frames.open`; a page lets the frame origin it is opened `within` frame it.
  
  `pages_render` takes `block: { id, crop? }` and shows one block alone, as large as fits in `viewport`: a picture, a part of it, or one visual. A `Renderer` gets `block` in its job, says the `size` of its picture, and answers `no-block` when the page shows none. A render opens the pages that its page shows in frames when their link is shared. A person zooms a picture to its own size.
- cfcef83: A viewer sees a change as soon as it is saved. `pages_heads` takes the heads the host knows as `after` and a `waitMs` of at most the new limit `maxWaitMs`, and the Store holds the request until the heads differ. Without them it answers at once, as before. The host lets the Store wait, asks only while the viewer can see the page, and no longer takes `intervalMs`.
  
  Every capability must now carry `maxWaitMs`. A Store needs the ports `wake` and `timers` and the limits `holds`, and `release()` ends what it holds. `createMemoryWake` is the `Wake` of one process, and `across` of the SQLite storage makes it one of all that open the file. A `Wake` that hangs or fails holds nothing up, and its failure is a `WakeRecord` for the `Logger`. `HostPorts` takes `now`, `sight` and `places`, so that one browser has at most 3 requests held, and the `host` of a `StoreLink` a signal that is aborted when the host gives a request up. `open` takes `wake` and `holds`, and the command `--max-wait`.
  
  A view that was hidden, or opened unseen, has every commit it missed as soon as it is shown: the host first sends it the last one, which shows it the gap.
  
  A Store keeps the last commit of every scope, whatever its age, so a view that comes back after a longer time than commits are kept still learns that it must list again.
  
  A view of a host with `liveChanges` no longer asks for `commits` every `syncIntervalMs`, only that long after a try that failed.
- 1d05fcd: Add the layout report. `pages_render` takes `part`, the id of a slide: the picture is of that slide alone, and `diagnostics` has a `LayoutFinding` for each thing that looks wrong on it, with the elements and their boxes. Words less than 16 px from an edge are found too, as `near_edge`. The answer to a `deck_edit` has the same in words as `layout`, for the slides that the edit changed. It is absent when nothing looks wrong, and says so in a line when nobody could look.
  
  `Follower.reset` gets the `seq` of what it is given. `DeckEdited` names its `slides`.
  
  A host asks a view with `agentpages/view/inspect`. `connect` takes the function that answers it, and `Mounted` has `inspect`. `RenderJob.inspect` lists the parts to check. `Picture.inspection` holds the result. The document that frames the page of a render has the global `inspectPage`. A handler of a peer gets the `id` of a request.
- 7d78be1: Add live collections. A type declares a collection `live` under a model; its documents hold a state that updates merge into, by the commit ops `merge` and `restore`, and every revision can be listed with `state/history` and read with `state/get`. A `Change` can carry an `update` and `notices`. The `state` capability gains `maxUpdateBytes`, `maxLiveBytes` and `models`. A Store takes its models as a port, `models`, and has `edit` and `read` for an agent's work on a live document. A client follows one with `state.live`. `storeSuite` gains the cases of live documents and exports `lettersModel` for them.
- f50e48d: Links of a page open. A host answers `ui/open-link` and reports a `link` event, and `client.openLink(url)` asks for it. The command opens a link in a new tab when the viewer has just clicked, and shows any other for them to open or dismiss. The document editor opens a link with a click when it is read-only and with ⌘-click or Ctrl-click otherwise: `mountDocEditor` takes `openLink`. A page's frame no longer loads in a tab of its own.
- 66c96e0: Add the feature `presence`: which views of a page are open now, and what each shows the others, such as a cursor. `client.presence(read)` sets and follows it. The Store keeps it in the new port `Presences`, of which `createMemoryPresences` is the one for a single process, and tells hosts of it with the `pages_heads` it holds. `HostPorts.id` now gives UUIDs, and `Serving` takes a `viewId`.
  
  A Store answers `InvalidParams` to a viewer whose name is empty or longer than 255 characters.
  
  `open` of `agentpages` takes `presences`. Its log has no HTTP record of a request that the Store has the record of.
- de64780: Whoever can read a page can save a copy of it, in the formats of its type and as PDF. `agentpages/pages/download`, `files.download` in the client, answers with the file that `pages/export` would save and changes nothing. `agentpages/view/export` and the limit `exportTimeoutMs` are gone: the Store makes every file.
  
  Renders, exports as PDF and downloads wait in one queue of the Store, in which a page has one download at a time and downloads leave the last places to the others. So `Renderer.render` takes the job, and a renderer answers `busy` no more. A file names a person as the viewer who asks sees them. A Word file has the times of when its text last changed, which `DocExporting.at` says, so the same page gives the same bytes. A long document is printed as Markdown many times faster, unless most of its lines have signs to escape.
- d293a76: Agents see their pages: with Chromium installed, the command takes the pictures of `pages_render`. `run` takes the way to start a browser beside its assets, `open` takes `startBrowser`, and an `App` has `close`.
- 20dd03e: Comments on the words of a document and suggestions. Threads gain an anchor, the words that carry them, a count of changes, `to: "agent"` and reactions; `comments_start`, `comments_reopen` and `comments_react` are tools. `doc_edit` takes `suggest`, `detach` and the ops `accept` and `reject`. A host and a view tell each other of threads (section 4.7), and the editor comments, suggests, accepts and rejects. Comments, on words, blocks and cells, and suggestions are spans beside the text, which name their letters by their Yjs ids, so they stay on exactly those. A caret stays where it is when someone marks the words around it.
- 36890c6: Anyone can host a server with parts of their own. `open` takes `key`, `authenticator`, `capability` and `limiter` in place of `secrets`, and `CAPABILITY`, `readAssets` and `agentpages/assets/*` are exported. `--origin` names the address of a proxy with TLS in front of the command, and an origin without TLS is refused unless it is `localhost`. A request for another host is told what to change. A browser signs in once more: its session is now made from the token alone. The proxy of a render reaches a deployment at the port of its scheme, and where its name leads.
- 0a5eb9c: People change slides: who may write a deck selects, drags, resizes, turns, groups, orders, copies and deletes what is on a slide, with guides and undo, and adds, moves, duplicates, skips and deletes slides in the strip.
  
  `@agentpages/deck` exports `thingOf`, `thingsFrom`, `propertiesOf`, `freeId`, `lookOfSlide`, `undoDeck`, `undoSlide` and `INHERITED` for an editor.
  
  What an element holds is a document of its own in `words`, and so are the notes of a slide, so two people who add to one slide at once both keep all that they added. `@agentpages/deck` exports `idsEver` and `wordsOn`. The `agentpages` command takes 2000 ops in a commit.
- 0a5eb9c: Add the type of slides and its view: a deck is drawn from its live documents, in a strip and on a stage, with a full-screen show.
  
  A view may ask for `fullscreen` in its `permissions`. `readSlide` and `readDeck` replace the `read` of a document of `@agentpages/deck`.
- 0a5eb9c: A list of live documents can bring their states, so a view of many opens without a request for each. A deck shows its first slide before the rest is there.
- f50e48d: A view knows from the start whether its viewer may write. `pages_open` answers `viewerAccess`, `mount` takes it as `access`, and a view reads it as `client.capability.access`. The document editor is read-only from the start for a viewer who may only read: `createDocSession` and `mountDocEditor` take `access`.
- e678b1d: Add the type of whiteboards and its view: a board that a person moves and zooms, drawn element by element from its live document, in light and dark.
- 0a5eb9c: The words of slides are live text: people and agents who write in one element at once keep all that they wrote. What a run, an item or a cell looks like is in the text too, and documents refuse it.

### Patch Changes

- 72d1db0: A document's session saves at once on `flush()`, and the editor when the page is hidden or left. The command's pages sync every 5 seconds.
- 7d78be1: Harden live documents. A merge refuses an update that writes as a Store, reaches a clock beyond 2^32, holds content a document has not, or puts an item where its neighbours are not. Blocks are at most 23 deep. Letters that are written again are named in a map beside the text, and the Store leaves each such letter once. Folded documents are kept, so a keystroke costs what its update holds, and a read of thousands of blocks prints plain blocks directly. A find needs a letter, and deleting all the words of a block needs its guard. A person keeps their letters when the document is deleted, made again or restored. `maxLiveBytes` is 32 MiB.
  
  `DocPorts` has `maxUpdateBytes`. What a person wrote offline is saved in updates of at most that size. A page that is read again keeps its Yjs document, so undo reaches back past it, and a save whose outcome is unknown is always tried again.
- 3a62058: A page has the keys once it is shown, without a click in it first. The shell gives its frame the focus before the view loads, unless the person has it on something else, such as a comment they are writing. `postTo` posts to what is in a frame.
- f7a5591: The first script of a page finds the size of its window. It could be 0 by 0, and a chart that measured it at once was wrong. A frame now opens at `/frame#{ticket}`, where it waits until the browser knows its size, and then goes to the view. A render waits for the view, past a document marked with `OPENING_MARK`.
- cea05c3: An agent loads a small core and reads the rest by topic. A type has `guides`, a text for each topic, in place of `instructions`. `TypeInfo` names the `topics`, and the new tool `types_guide` returns the texts an agent asks for. A refusal with a `code` carries the `topic` that teaches the fix.
  
  How to choose ids, repeat a call and read on is said once, in the `instructions` of the MCP server, and no longer in the description of each tool. The input schema of `doc_edit` lists its ops as one object with each field once, whose `op` names the fields that go with each. And no input schema names its dialect, which MCP takes for 2020-12.
- f50e48d: A host whose `pages_heads` fails for now waits longer after each failure, up to `syncIntervalMs`, and asks as often as before once one succeeds. `HostPorts` takes `random`.
- cea05c3: An agent can put a refused call right from the refusal alone. The input of a tool is closed: a field it does not have, an empty list of ops, a blank text and an id that is not there are refused, where they were ignored before. Each refusal names every problem at once, by its path, with what came, what is allowed and the ids or the text there are now. An unknown tool, a malformed call and a Store that throws are failed tool results, and the text of one is its message in place of JSON.
- d293a76: A render reads the version of its page when its turn comes. It is killed when its process and its browser have more than 2 GB of resident memory. The welcome and the log say why a browser does not start.
- Updated dependencies [13f2b5f]
- Updated dependencies [3723252]
- Updated dependencies [ba65f01]
- Updated dependencies [d486130]
- Updated dependencies [1a992e7]
- Updated dependencies [e678b1d]
- Updated dependencies [7bf476b]
- Updated dependencies [e678b1d]
- Updated dependencies [7bf476b]
- Updated dependencies [c6b0820]
- Updated dependencies [47df6d8]
- Updated dependencies [6f06509]
- Updated dependencies [d486130]
- Updated dependencies [85802cf]
- Updated dependencies [1567bab]
- Updated dependencies [0a5eb9c]
- Updated dependencies [0a5eb9c]
- Updated dependencies [30daffb]
- Updated dependencies [ddf0a7c]
- Updated dependencies [0a5eb9c]
- Updated dependencies [6a3c42e]
- Updated dependencies [72d1db0]
- Updated dependencies [de64780]
- Updated dependencies [72d1db0]
- Updated dependencies [b3890fb]
- Updated dependencies [de64780]
- Updated dependencies [72d1db0]
- Updated dependencies [d486130]
- Updated dependencies [de64780]
- Updated dependencies [7d78be1]
- Updated dependencies [4dd400d]
- Updated dependencies [7d78be1]
- Updated dependencies [0a5eb9c]
- Updated dependencies [7d78be1]
- Updated dependencies [7d78be1]
- Updated dependencies [f7a5591]
- Updated dependencies [cea05c3]
- Updated dependencies [cfcef83]
- Updated dependencies [93cc8d1]
- Updated dependencies [de64780]
- Updated dependencies [d486130]
- Updated dependencies [d486130]
- Updated dependencies [20dd03e]
- Updated dependencies [1d05fcd]
- Updated dependencies [d486130]
- Updated dependencies [7d78be1]
- Updated dependencies [7d78be1]
- Updated dependencies [1bc7d10]
- Updated dependencies [7d78be1]
- Updated dependencies [f50e48d]
- Updated dependencies [0a5eb9c]
- Updated dependencies [cea05c3]
- Updated dependencies [eaab7eb]
- Updated dependencies [30daffb]
- Updated dependencies [66c96e0]
- Updated dependencies [7d78be1]
- Updated dependencies [280557b]
- Updated dependencies [de64780]
- Updated dependencies [d293a76]
- Updated dependencies [7bd6bfd]
- Updated dependencies [eadeaab]
- Updated dependencies [cea05c3]
- Updated dependencies [d293a76]
- Updated dependencies [d293a76]
- Updated dependencies [d293a76]
- Updated dependencies [20dd03e]
- Updated dependencies [d486130]
- Updated dependencies [d486130]
- Updated dependencies [36890c6]
- Updated dependencies [0a5eb9c]
- Updated dependencies [0a5eb9c]
- Updated dependencies [7d78be1]
- Updated dependencies [0a5eb9c]
- Updated dependencies [a47c173]
- Updated dependencies [465ef2f]
- Updated dependencies [d9180db]
- Updated dependencies [3ab82cc]
- Updated dependencies [52c971a]
- Updated dependencies [a0a5d52]
- Updated dependencies [cbb2fc3]
- Updated dependencies [7d78be1]
- Updated dependencies [d486130]
- Updated dependencies [0a5eb9c]
- Updated dependencies [7d78be1]
- Updated dependencies [f50e48d]
- Updated dependencies [e678b1d]
- Updated dependencies [20dd03e]
- Updated dependencies [0a5eb9c]
  - @agentpages/protocol@0.1.0
  - @agentpages/sqlite@0.1.0
  - @agentpages/doc@0.1.0
  - @agentpages/prose@0.1.0
  - @agentpages/whiteboard@0.1.0
  - @agentpages/mcp@0.1.0
  - @agentpages/server@0.1.0
  - @agentpages/board@0.1.0
  - @agentpages/renderer@0.1.0
  - @agentpages/slides@0.1.0
  - @agentpages/deck@0.1.0
  - @agentpages/storage@0.1.0
