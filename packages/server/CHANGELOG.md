# @agentpages/server

## 0.1.0

### Minor Changes

- 7bf476b: Agents edit and read whiteboards with `board_edit` and `board_read`, which a Store that has the model `board` lists. The local server has it.
- 85802cf: A PDF of a deck, with its notes or without, and a ZIP of the PNG of each slide. `export` and `download` with the `format` `pdf` print the slides that the view lays out, a page for each slide, with real text and links that work, and say what the file does not show. `notes: true` adds what is written beside each slide; the `format` `png` pictures each slide. A Store has `export` and `download` wherever it has files and state, so whoever may read a deck can download it from its view.
  
  A host asks a view with `agentpages/view/print` to lay its page out. `connect` takes the function that answers it, and `Mounted` has `print`. `ViewPrintParams` has `as`, `pdf` or `png`. The `print` of a `RenderJob` is `page` or a `SheetsFile`, and a `Picture` has the `printout`. `reasonOf` and `saveDownload` of the client say why a call failed and give a downloaded file to the person. The document that frames the page of a render has the global `printPage`.
- 30daffb: A deck as a PowerPoint file, for an agent with `pages_export` and for whoever reads it from its view. The type `slides` declares the format `pptx` in its `exports`, and the Store has the view make it in the renderer with the new `agentpages/view/export`. `ViewHandlers` and `Mounted` have `export`, a `RenderJob` has `export`, a `Picture` has the `losses` of the file the view made, and the document that frames the page of a render has the global `exportPage`. `pptxOf` takes the slides with what each holds, and `slide` gets the slide, not its id.
- 0a5eb9c: Agents edit and read decks with `deck_edit` and `deck_read`: slides and elements as HTML, many ops over many slides in one commit. A Store that has the models `deck` and `slide` takes a `DeckEditor` as the port `decks`, which `createDeckEditor` makes. `ToolInfo` names its `models` in place of one `model`.
  
  An edit that leaves something with a colour or a font that the theme does not have is refused as `token_none`. A restyle says which elements keep a look of their own, and which had a style that is gone.
  
  The theme of a deck holds `layouts`. `insert` takes `{ slides }`, slides made from layouts with the words for each, and `{ section }`. An op can name a section, and the `attrs` of a slide take `notes`.
  
  `deck_edit` takes quoted words (`find`), cells (`row`, `col`), `text` and the op `format`, in the terms of `doc_edit`. Rows and columns of a table are inserted as `<tr>` and deleted by number.
  
  `DECK_GUIDES` teaches an agent to make a deck that works in a room.
- de64780: A document tab exports to Markdown and Word, and a Word file imports as a new tab, through `pages_export` and `doc_import` in the Store.
- de64780: `pages_export` makes a PDF of a page, or of a tab of a document, in a Store with a renderer, and the document's menu downloads one. A `RenderJob` may carry `print`, and `Picture.png` is now `data`. A paragraph of thousands of words can be read.
- de64780: Add tabs, chips and versions to documents. `doc_edit` and `doc_read` take a `tab`; `doc_read` takes a `revision` and the views `since` and `tabs`; a quote takes `all`. Markdown has chips of dates, people, choices and tabs, named by the collections `tabs`, `enums` and `people`. The editor lists the tabs, shows chips with their menus, and restores earlier versions. `createDocSession` takes the tab it keeps.
- 7d78be1: Agents edit and read documents with `doc_edit` and `doc_read`. `proseModel` keeps the text of a document as Yjs updates, which a Store merges without losing words. `pages_publish` may leave out `typeVersion`, and an error may carry `code` and `current`.
- 4dd400d: Visuals in documents. Code in `chart`, `svg`, `csv`, `latex`, `mermaid` and `markdown` is drawn; a picture is `![alt](file:<id> "caption")`, with `alt`, `caption`, `width` and `align` set by `set`. The Store refuses an agent's visual that would not be drawn (`visual_invalid`). The editor highlights code, draws charts and drawings, lets a person reword a drawing's labels and paste, drop, size and caption pictures, and loads KaTeX, Mermaid or marked from one origin, pinned by hash, only when a document needs one. Whoever hosts documents names that origin with `docType(html, { scriptsOrigin })`; `open` rejects a type whose sources its policy would leave out.
  
  Pages in documents: `::page{url="…"}` shows another page in its own sandboxed frame, opened by the reader as themselves. An agent writes `::page{id=…}` for a page it owns, which the Store writes as its link (`page_none` otherwise). Hosts given `open` advertise `frames`; the client has `frames.open`; a page lets the frame origin it is opened `within` frame it.
  
  `pages_render` takes `block: { id, crop? }` and shows one block alone, as large as fits in `viewport`: a picture, a part of it, or one visual. A `Renderer` gets `block` in its job, says the `size` of its picture, and answers `no-block` when the page shows none. A render opens the pages that its page shows in frames when their link is shared. A person zooms a picture to its own size.
- 7d78be1: A live `prose` document is one Yjs `Text`, in which a marker ends each block, in place of an `XmlFragment` of elements. A split inserts a marker and a join deletes one, so no letter is copied; `split` and its repairs are gone. Letters that undo, redo or a restore write again are named in a map, `again`, and the Store leaves one of each.
  
  `@agentpages/doc` binds its editor to the text itself, and no longer depends on `@tiptap/y-tiptap` or `y-protocols`.
  
  `LiveChange` has no `state`: a Store measures a state at a checkpoint, or when the bytes it keeps pass `maxLiveBytes`. A delete of a live document is an edit of its one state, so the document keeps its Yjs identity for as long as its page.
- cea05c3: An agent loads a small core and reads the rest by topic. A type has `guides`, a text for each topic, in place of `instructions`. `TypeInfo` names the `topics`, and the new tool `types_guide` returns the texts an agent asks for. A refusal with a `code` carries the `topic` that teaches the fix.
  
  How to choose ids, repeat a call and read on is said once, in the `instructions` of the MCP server, and no longer in the description of each tool. The input schema of `doc_edit` lists its ops as one object with each field once, whose `op` names the fields that go with each. And no input schema names its dialect, which MCP takes for 2020-12.
- cfcef83: A viewer sees a change as soon as it is saved. `pages_heads` takes the heads the host knows as `after` and a `waitMs` of at most the new limit `maxWaitMs`, and the Store holds the request until the heads differ. Without them it answers at once, as before. The host lets the Store wait, asks only while the viewer can see the page, and no longer takes `intervalMs`.
  
  Every capability must now carry `maxWaitMs`. A Store needs the ports `wake` and `timers` and the limits `holds`, and `release()` ends what it holds. `createMemoryWake` is the `Wake` of one process, and `across` of the SQLite storage makes it one of all that open the file. A `Wake` that hangs or fails holds nothing up, and its failure is a `WakeRecord` for the `Logger`. `HostPorts` takes `now`, `sight` and `places`, so that one browser has at most 3 requests held, and the `host` of a `StoreLink` a signal that is aborted when the host gives a request up. `open` takes `wake` and `holds`, and the command `--max-wait`.
  
  A view that was hidden, or opened unseen, has every commit it missed as soon as it is shown: the host first sends it the last one, which shows it the gap.
  
  A Store keeps the last commit of every scope, whatever its age, so a view that comes back after a longer time than commits are kept still learns that it must list again.
  
  A view of a host with `liveChanges` no longer asks for `commits` every `syncIntervalMs`, only that long after a try that failed.
- 93cc8d1: Add what files, comments and heads need to the spec and the protocol. A host names a page by the `url` its viewer presented: `comments_start` takes `url` in place of `pageId`, and `comments_list`, `comments_reply` and `comments_resolve` are host operations that do the same. The new host operation `pages_heads` returns `Heads`, the numbers a host compares to learn that a page, its state or its comments changed. `limits` gains `maxThreadEntries`, which every capability must now carry. `toBase64` and `fromBase64` turn bytes into the base64 of the spec and back, and `fromBase64` throws on text that is not canonical. `PagesOpenParams` is now `Presented`. The Store answers the new host operations with `unknown-method` until it has them.
- d486130: A live model is told the largest update of its Store with each edit: `edit(document, { edit, maxUpdateBytes })`. The document model refuses an edit that makes a row of a table larger than that, with the code `row_too_large`. What a block says beside its text, such as the caption of a picture, is refused with `block_too_large`, and an editor does not write what would not fit.
- 1d05fcd: Add the layout report. `pages_render` takes `part`, the id of a slide: the picture is of that slide alone, and `diagnostics` has a `LayoutFinding` for each thing that looks wrong on it, with the elements and their boxes. Words less than 16 px from an edge are found too, as `near_edge`. The answer to a `deck_edit` has the same in words as `layout`, for the slides that the edit changed. It is absent when nothing looks wrong, and says so in a line when nobody could look.
  
  `Follower.reset` gets the `seq` of what it is given. `DeckEdited` names its `slides`.
  
  A host asks a view with `agentpages/view/inspect`. `connect` takes the function that answers it, and `Mounted` has `inspect`. `RenderJob.inspect` lists the parts to check. `Picture.inspection` holds the result. The document that frames the page of a render has the global `inspectPage`. A handler of a peer gets the `id` of a request.
- 7d78be1: Add live collections. A type declares a collection `live` under a model; its documents hold a state that updates merge into, by the commit ops `merge` and `restore`, and every revision can be listed with `state/history` and read with `state/get`. A `Change` can carry an `update` and `notices`. The `state` capability gains `maxUpdateBytes`, `maxLiveBytes` and `models`. A Store takes its models as a port, `models`, and has `edit` and `read` for an agent's work on a live document. A client follows one with `state.live`. `storeSuite` gains the cases of live documents and exports `lettersModel` for them.
- 7d78be1: Nobody writes into a live document as someone else. A `LiveModel` has `writers`, which says under which names an update writes, and a Store refuses a name that another caller wrote under first with the code `writer_taken`. `prose` names the Yjs clients, and refuses letters where the document has others of the same client.
- 1bc7d10: Add `createAgentServer(store)` to `@agentpages/mcp`: the MCP server of a Store for one agent, on the official TypeScript SDK, with its tools, the resources of its html versions and its capability under the extension identifier. `@agentpages/protocol` gains `TOOL_DESCRIPTIONS`, the limit `maxRequestBytes`, `pageOfResourceUri`, `PAGE_RESOURCE_URI_TEMPLATE` and `isToolName`, and `toolInputSchema` now returns one object schema for every tool, with no `allOf`, as MCP requires. `Store.tools` is typed as `readonly ToolName[]`. A Store takes no `render` in its capability until it renders, and refuses a `maxRequestBytes` below its html or file limit.
- cea05c3: An agent can put a refused call right from the refusal alone. The input of a tool is closed: a field it does not have, an empty list of ops, a blank text and an id that is not there are refused, where they were ignored before. Each refusal names every problem at once, by its path, with what came, what is allowed and the ids or the text there are now. An unknown tool, a malformed call and a Store that throws are failed tool results, and the text of one is its message in place of JSON.
- 66c96e0: Add the feature `presence`: which views of a page are open now, and what each shows the others, such as a cursor. `client.presence(read)` sets and follows it. The Store keeps it in the new port `Presences`, of which `createMemoryPresences` is the one for a single process, and tells hosts of it with the `pages_heads` it holds. `HostPorts.id` now gives UUIDs, and `Serving` takes a `viewId`.
  
  A Store answers `InvalidParams` to a viewer whose name is empty or longer than 255 characters.
  
  `open` of `agentpages` takes `presences`. Its log has no HTTP record of a request that the Store has the record of.
- de64780: Whoever can read a page can save a copy of it, in the formats of its type and as PDF. `agentpages/pages/download`, `files.download` in the client, answers with the file that `pages/export` would save and changes nothing. `agentpages/view/export` and the limit `exportTimeoutMs` are gone: the Store makes every file.
  
  Renders, exports as PDF and downloads wait in one queue of the Store, in which a page has one download at a time and downloads leave the last places to the others. So `Renderer.render` takes the job, and a renderer answers `busy` no more. A file names a person as the viewer who asks sees them. A Word file has the times of when its text last changed, which `DocExporting.at` says, so the same page gives the same bytes. A long document is printed as Markdown many times faster, unless most of its lines have signs to escape.
- d293a76: A Store given a `Renderer` port has `pages_render`: the picture goes to the agent as an MCP image block. A `render` principal reads one page, whatever its access, and changes nothing.
- 20dd03e: Comments on the words of a document and suggestions. Threads gain an anchor, the words that carry them, a count of changes, `to: "agent"` and reactions; `comments_start`, `comments_reopen` and `comments_react` are tools. `doc_edit` takes `suggest`, `detach` and the ops `accept` and `reject`. A host and a view tell each other of threads (section 4.7), and the editor comments, suggests, accepts and rejects. Comments, on words, blocks and cells, and suggestions are spans beside the text, which name their letters by their Yjs ids, so they stay on exactly those. A caret stays where it is when someone marks the words around it.
- 0a5eb9c: A list of live documents can bring their states, so a view of many opens without a request for each. A deck shows its first slide before the rest is there.
- 465ef2f: Add `@agentpages/sqlite`, a storage adapter that keeps a Store in one SQLite file through `node:sqlite`. Its locks are a queue of tickets in the database with a lease, so they hold across processes and a process that died frees them. `Clock` moves from the server to `@agentpages/storage`, which now says that a value is saved as it is when `put` is called. `storageSuite` gains the cases of copied values, and the conformance package gains `across`, which runs a suite over several connections, and `durableSuite` for a storage that several processes open. A `cursor` is printable ASCII, as the keys of a storage are: `PagingSchema` refuses any other, and the protocol gains `CURSOR_PATTERN`.
- d9180db: Add comments and `pages_heads` to the Store. `comments_list`, `comments_reply` and `comments_resolve` are tools of an agent, and with `comments_start` operations a host runs for a viewer by the `url` they present. Every Store has them: they are no feature. `pages_heads` returns the numbers a host polls to learn that a page, its state or its comments changed, with one read and no lock. A remembered reply or resolve keeps the size and status of its thread, not the thread. `storeSuite` gains the core cases of comments and heads, which start threads through `host` and need a `maxThreadEntries` of at least 3. The example `maxThreadEntries` of the spec is now 100.
- 3ab82cc: Add the first part of the Store. `createStore` answers the pages and types tools and the host operation `pages_open` over six ports: storage, clock, ids, logger, rate limiter and schema compiler. It comes with a memory storage and an Ajv schema compiler. The protocol gains the `maxSchemaBytes` limit with `schemaProblem`, the `Opened` type, and the host operations with their schemas. The storage port has its own package of types, `@agentpages/storage`, and the protocol gains `Answer`, what a Store answers. The new conformance package holds the tests every Store and storage adapter must pass, and a storage decorator that fails where a test says.
- 52c971a: Add files to the Store: `files_put`, `files_get`, `files_list` and `files_delete` as tools and as view methods, when the capability has `files`. A file is stored as its `FileInfo` and its bytes, under its page. `storeSuite` gets the files cases, or the case that says files are not there, and `storageSuite` a case for bytes of 4 MiB. The `Value` of a storage documents that bytes may be as large as the largest file.
  
  `@agentpages/protocol` exports `isBase64`, which checks canonical base64 in linear time, in place of `BASE64_PATTERN`, which overflowed the stack on a blob of a few MiB. The `inputSchema` of `files_put` says that `blob` is a string with `contentEncoding: "base64"`. A request whose params throw while the Store reads them is answered `Internal` and logged.
- a0a5d52: Add state and identity to the Store. The Store answers `state_get`, `state_list`, `state_commit` and `state_commits`, and gains `view`, which answers the same four as methods of a view, and `identity/get`, for the page behind the link the host holds. A commit to the page scope of a typed page is checked against the schemas of its type version. `pages_publish` refuses a change of a page's kind or `typeId`. A tool or method exists exactly when the Store advertises its feature. `createStore` takes an `actorKey` of at least 32 bytes: the `id` of a viewer is the HMAC-SHA-256 of the page and the subject under it, so it differs from page to page. A repeat with the same params gets its first result before the limits, and an `opId` used with other params is refused after them. The Store keeps the 1024 compiled schemas it used last. The conformance `Driver` gains `view`, a viewer can have a `name`, and `storeSuite` gains the cases of state, identity and typed pages, with one that plays random commits against a model. It picks the cases from the capability of the Store: for each of `state` and `identity`, what the feature does or that it is not there. The function that makes a driver is no longer async.
- cbb2fc3: Add `sweep(limit)` to the Store. It clears up to `limit` remembered requests and up to `limit` commits that are `requestTimeoutMs` past their retention, and resolves with how many: 0 means nothing is past retention now. The deployment calls it on a timer. `state/commits` answers `ResyncRequired` when a commit it would return was deleted.
- f50e48d: A view knows from the start whether its viewer may write. `pages_open` answers `viewerAccess`, `mount` takes it as `access`, and a view reads it as `client.capability.access`. The document editor is read-only from the start for a viewer who may only read: `createDocSession` and `mountDocEditor` take `access`.
- 20dd03e: Suggestions that can be trusted. `merge` and `edit` of a `LiveModel` take who writes, as `by`, which the Store sets: an update that suggests in the name of someone else is refused with the code `not_author`. When two people accept and reject a suggestion at once, the decision that the Store has first stands for everyone, and the editor tells the other person. A row or a cell that someone brings back after a restore goes into its table.
  
  Who has another name since goes on with what they suggested. Who splits a block whose author takes back at once that it comes or goes is not refused. Letters that are said to be written again and read otherwise than those they name are refused, so nobody has words shown as somebody else's suggestion. Who undoes a decision so long after it that the Store cannot compare the words any more proposes them again in their own name. What a decision takes away goes also when somebody else moved its block meanwhile.
- 0a5eb9c: The words of slides are live text: people and agents who write in one element at once keep all that they wrote. What a run, an item or a cell looks like is in the text too, and documents refuse it.

### Patch Changes

- 1a992e7: The type `whiteboard` teaches agents to draw and change boards, by topic: `drawing` for flow charts, mind maps and notes in columns, `editing` for changes while people work, deletes and reads of what changed. The instructions of the MCP server offer both topics. A refusal of `board_edit` or `board_read` names the topic that teaches it. `MOST_BOARD_TEXT` is the most characters an element says.
- 47df6d8: Add what the page bridge is built on. `createPeer` is one end of a JSON-RPC 2.0 conversation over a `Port` and `Timers`: it matches answers to requests by `id`, resolves `timeout` after `timeoutMs` and `closed` on close, and drops what is not JSON-RPC (`JsonRpcMessageSchema`). `InitializeResultSchema`, `MCP_APPS_VERSION` and the method names are the MCP Apps handshake as agentpages uses it. `retryWaitMs` is the wait before a retry.
  
  `HostRequest` and `ViewRequest` are a request to a Store without its principal. The `HostCall` and `ViewCall` of `@agentpages/server` extend them and are otherwise unchanged.
  
  The spec says which MCP Apps messages a host of a page sends, which `protocolVersion`, how often it pings, and how JSON-RPC ids and malformed messages are treated.
- 6a3c42e: Request fingerprints and viewer ids are digested as bytes, so a request with large params costs its size once.
- 7d78be1: Harden live documents. A merge refuses an update that writes as a Store, reaches a clock beyond 2^32, holds content a document has not, or puts an item where its neighbours are not. Blocks are at most 23 deep. Letters that are written again are named in a map beside the text, and the Store leaves each such letter once. Folded documents are kept, so a keystroke costs what its update holds, and a read of thousands of blocks prints plain blocks directly. A find needs a letter, and deleting all the words of a block needs its guard. A person keeps their letters when the document is deleted, made again or restored. `maxLiveBytes` is 32 MiB.
  
  `DocPorts` has `maxUpdateBytes`. What a person wrote offline is saved in updates of at most that size. A page that is read again keeps its Yjs document, so undo reaches back past it, and a save whose outcome is unknown is always tried again.
- d293a76: A render reads the version of its page when its turn comes. It is killed when its process and its browser have more than 2 GB of resident memory. The welcome and the log say why a browser does not start.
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
  - @agentpages/storage@0.1.0
