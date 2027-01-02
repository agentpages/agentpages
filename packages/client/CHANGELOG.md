# @agentpages/client

## 0.1.0

### Minor Changes

- c6b0820: Add the page's side of the bridge. `connect(ports)` runs the `ui/initialize` handshake and gives a `Client` with `state`, `identity` and `files`, each present exactly when the host advertises it. Every call resolves with a `CallResult` and never rejects: answers are checked against the protocol's schemas, and a timeout or a retryable error is retried up to 6 times with the same `opId`.
  
  `state.commit` sends commits one at a time in order. A commit that runs out of attempts stays first and is tried again every `syncIntervalMs`; one that fails for good, or whose `opId` is older than `opRetentionSeconds`, is reported with every commit behind it. `state.watchUnsent` says how many are unsent. `state.follow` lists collections and keeps a `Follower` in step with the commit log: each commit once, in `seq` order, gaps fetched with `commits`, and a new list on `ResyncRequired`.
  
  What a `Follower` or a `watchUnsent` listener throws goes to the `report` port and changes nothing the client does next. A cancelled follower sends nothing more. After `ui/resource-teardown` the view answers `{}` and sends nothing more: every call is `closed`, and each follower is told once that it is not current.
  
  `browserPorts()` are the ports of a page in an iframe. The cores take ports, so they run without a DOM.
  
  In `@agentpages/protocol`, a handler of a peer can answer `{ result, last: true }`: the peer posts that answer, then closes. `windowPort` and `browserTimers` are the browser ports the client and the host share.
- 85802cf: A PDF of a deck, with its notes or without, and a ZIP of the PNG of each slide. `export` and `download` with the `format` `pdf` print the slides that the view lays out, a page for each slide, with real text and links that work, and say what the file does not show. `notes: true` adds what is written beside each slide; the `format` `png` pictures each slide. A Store has `export` and `download` wherever it has files and state, so whoever may read a deck can download it from its view.
  
  A host asks a view with `agentpages/view/print` to lay its page out. `connect` takes the function that answers it, and `Mounted` has `print`. `ViewPrintParams` has `as`, `pdf` or `png`. The `print` of a `RenderJob` is `page` or a `SheetsFile`, and a `Picture` has the `printout`. `reasonOf` and `saveDownload` of the client say why a call failed and give a downloaded file to the person. The document that frames the page of a render has the global `printPage`.
- 30daffb: A deck as a PowerPoint file, for an agent with `pages_export` and for whoever reads it from its view. The type `slides` declares the format `pptx` in its `exports`, and the Store has the view make it in the renderer with the new `agentpages/view/export`. `ViewHandlers` and `Mounted` have `export`, a `RenderJob` has `export`, a `Picture` has the `losses` of the file the view made, and the document that frames the page of a render has the global `exportPage`. `pptxOf` takes the slides with what each holds, and `slide` gets the slide, not its id.
- de64780: A document tab exports to Markdown and Word, and a Word file imports as a new tab, through `pages_export` and `doc_import` in the Store.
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
- 20dd03e: Comments on the words of a document and suggestions. Threads gain an anchor, the words that carry them, a count of changes, `to: "agent"` and reactions; `comments_start`, `comments_reopen` and `comments_react` are tools. `doc_edit` takes `suggest`, `detach` and the ops `accept` and `reject`. A host and a view tell each other of threads (section 4.7), and the editor comments, suggests, accepts and rejects. Comments, on words, blocks and cells, and suggestions are spans beside the text, which name their letters by their Yjs ids, so they stay on exactly those. A caret stays where it is when someone marks the words around it.
- 7d78be1: The state of a client has the limits that the host advertises, and an editor takes the most bytes of an update from there. `watchUnsent` also tells whether a commit got no answer, and an editor then says that it is offline.
- 0a5eb9c: A list of live documents can bring their states, so a view of many opens without a request for each. A deck shows its first slide before the rest is there.
- f50e48d: A view knows from the start whether its viewer may write. `pages_open` answers `viewerAccess`, `mount` takes it as `access`, and a view reads it as `client.capability.access`. The document editor is read-only from the start for a viewer who may only read: `createDocSession` and `mountDocEditor` take `access`.

### Patch Changes

- 7d78be1: A live `prose` document is one Yjs `Text`, in which a marker ends each block, in place of an `XmlFragment` of elements. A split inserts a marker and a join deletes one, so no letter is copied; `split` and its repairs are gone. Letters that undo, redo or a restore write again are named in a map, `again`, and the Store leaves one of each.
  
  `@agentpages/doc` binds its editor to the text itself, and no longer depends on `@tiptap/y-tiptap` or `y-protocols`.
  
  `LiveChange` has no `state`: a Store measures a state at a checkpoint, or when the bytes it keeps pass `maxLiveBytes`. A delete of a live document is an edit of its one state, so the document keeps its Yjs identity for as long as its page.
- 7d78be1: The cases of live documents fail when any step of them does, and code that no requirement needs is gone.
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
