# @agentpages/conformance

## 0.1.0

### Minor Changes

- 7bf476b: Agents edit and read whiteboards with `board_edit` and `board_read`, which a Store that has the model `board` lists. The local server has it.
- 0a5eb9c: Agents edit and read decks with `deck_edit` and `deck_read`: slides and elements as HTML, many ops over many slides in one commit. A Store that has the models `deck` and `slide` takes a `DeckEditor` as the port `decks`, which `createDeckEditor` makes. `ToolInfo` names its `models` in place of one `model`.
  
  An edit that leaves something with a colour or a font that the theme does not have is refused as `token_none`. A restyle says which elements keep a look of their own, and which had a style that is gone.
  
  The theme of a deck holds `layouts`. `insert` takes `{ slides }`, slides made from layouts with the words for each, and `{ section }`. An op can name a section, and the `attrs` of a slide take `notes`.
  
  `deck_edit` takes quoted words (`find`), cells (`row`, `col`), `text` and the op `format`, in the terms of `doc_edit`. Rows and columns of a table are inserted as `<tr>` and deleted by number.
  
  `DECK_GUIDES` teaches an agent to make a deck that works in a room.
- cfcef83: A viewer sees a change as soon as it is saved. `pages_heads` takes the heads the host knows as `after` and a `waitMs` of at most the new limit `maxWaitMs`, and the Store holds the request until the heads differ. Without them it answers at once, as before. The host lets the Store wait, asks only while the viewer can see the page, and no longer takes `intervalMs`.
  
  Every capability must now carry `maxWaitMs`. A Store needs the ports `wake` and `timers` and the limits `holds`, and `release()` ends what it holds. `createMemoryWake` is the `Wake` of one process, and `across` of the SQLite storage makes it one of all that open the file. A `Wake` that hangs or fails holds nothing up, and its failure is a `WakeRecord` for the `Logger`. `HostPorts` takes `now`, `sight` and `places`, so that one browser has at most 3 requests held, and the `host` of a `StoreLink` a signal that is aborted when the host gives a request up. `open` takes `wake` and `holds`, and the command `--max-wait`.
  
  A view that was hidden, or opened unseen, has every commit it missed as soon as it is shown: the host first sends it the last one, which shows it the gap.
  
  A Store keeps the last commit of every scope, whatever its age, so a view that comes back after a longer time than commits are kept still learns that it must list again.
  
  A view of a host with `liveChanges` no longer asks for `commits` every `syncIntervalMs`, only that long after a try that failed.
- 7d78be1: Add live collections. A type declares a collection `live` under a model; its documents hold a state that updates merge into, by the commit ops `merge` and `restore`, and every revision can be listed with `state/history` and read with `state/get`. A `Change` can carry an `update` and `notices`. The `state` capability gains `maxUpdateBytes`, `maxLiveBytes` and `models`. A Store takes its models as a port, `models`, and has `edit` and `read` for an agent's work on a live document. A client follows one with `state.live`. `storeSuite` gains the cases of live documents and exports `lettersModel` for them.
- 7d78be1: Nobody writes into a live document as someone else. A `LiveModel` has `writers`, which says under which names an update writes, and a Store refuses a name that another caller wrote under first with the code `writer_taken`. `prose` names the Yjs clients, and refuses letters where the document has others of the same client.
- 66c96e0: Add the feature `presence`: which views of a page are open now, and what each shows the others, such as a cursor. `client.presence(read)` sets and follows it. The Store keeps it in the new port `Presences`, of which `createMemoryPresences` is the one for a single process, and tells hosts of it with the `pages_heads` it holds. `HostPorts.id` now gives UUIDs, and `Serving` takes a `viewId`.
  
  A Store answers `InvalidParams` to a viewer whose name is empty or longer than 255 characters.
  
  `open` of `agentpages` takes `presences`. Its log has no HTTP record of a request that the Store has the record of.
- d293a76: A Store given a `Renderer` port has `pages_render`: the picture goes to the agent as an MCP image block. A `render` principal reads one page, whatever its access, and changes nothing.
- 20dd03e: Comments on the words of a document and suggestions. Threads gain an anchor, the words that carry them, a count of changes, `to: "agent"` and reactions; `comments_start`, `comments_reopen` and `comments_react` are tools. `doc_edit` takes `suggest`, `detach` and the ops `accept` and `reject`. A host and a view tell each other of threads (section 4.7), and the editor comments, suggests, accepts and rejects. Comments, on words, blocks and cells, and suggestions are spans beside the text, which name their letters by their Yjs ids, so they stay on exactly those. A caret stays where it is when someone marks the words around it.
- 0a5eb9c: A list of live documents can bring their states, so a view of many opens without a request for each. A deck shows its first slide before the rest is there.
- 465ef2f: Add `@agentpages/sqlite`, a storage adapter that keeps a Store in one SQLite file through `node:sqlite`. Its locks are a queue of tickets in the database with a lease, so they hold across processes and a process that died frees them. `Clock` moves from the server to `@agentpages/storage`, which now says that a value is saved as it is when `put` is called. `storageSuite` gains the cases of copied values, and the conformance package gains `across`, which runs a suite over several connections, and `durableSuite` for a storage that several processes open. A `cursor` is printable ASCII, as the keys of a storage are: `PagingSchema` refuses any other, and the protocol gains `CURSOR_PATTERN`.
- d9180db: Add comments and `pages_heads` to the Store. `comments_list`, `comments_reply` and `comments_resolve` are tools of an agent, and with `comments_start` operations a host runs for a viewer by the `url` they present. Every Store has them: they are no feature. `pages_heads` returns the numbers a host polls to learn that a page, its state or its comments changed, with one read and no lock. A remembered reply or resolve keeps the size and status of its thread, not the thread. `storeSuite` gains the core cases of comments and heads, which start threads through `host` and need a `maxThreadEntries` of at least 3. The example `maxThreadEntries` of the spec is now 100.
- 3ab82cc: Add the first part of the Store. `createStore` answers the pages and types tools and the host operation `pages_open` over six ports: storage, clock, ids, logger, rate limiter and schema compiler. It comes with a memory storage and an Ajv schema compiler. The protocol gains the `maxSchemaBytes` limit with `schemaProblem`, the `Opened` type, and the host operations with their schemas. The storage port has its own package of types, `@agentpages/storage`, and the protocol gains `Answer`, what a Store answers. The new conformance package holds the tests every Store and storage adapter must pass, and a storage decorator that fails where a test says.
- 52c971a: Add files to the Store: `files_put`, `files_get`, `files_list` and `files_delete` as tools and as view methods, when the capability has `files`. A file is stored as its `FileInfo` and its bytes, under its page. `storeSuite` gets the files cases, or the case that says files are not there, and `storageSuite` a case for bytes of 4 MiB. The `Value` of a storage documents that bytes may be as large as the largest file.
  
  `@agentpages/protocol` exports `isBase64`, which checks canonical base64 in linear time, in place of `BASE64_PATTERN`, which overflowed the stack on a blob of a few MiB. The `inputSchema` of `files_put` says that `blob` is a string with `contentEncoding: "base64"`. A request whose params throw while the Store reads them is answered `Internal` and logged.
- a0a5d52: Add state and identity to the Store. The Store answers `state_get`, `state_list`, `state_commit` and `state_commits`, and gains `view`, which answers the same four as methods of a view, and `identity/get`, for the page behind the link the host holds. A commit to the page scope of a typed page is checked against the schemas of its type version. `pages_publish` refuses a change of a page's kind or `typeId`. A tool or method exists exactly when the Store advertises its feature. `createStore` takes an `actorKey` of at least 32 bytes: the `id` of a viewer is the HMAC-SHA-256 of the page and the subject under it, so it differs from page to page. A repeat with the same params gets its first result before the limits, and an `opId` used with other params is refused after them. The Store keeps the 1024 compiled schemas it used last. The conformance `Driver` gains `view`, a viewer can have a `name`, and `storeSuite` gains the cases of state, identity and typed pages, with one that plays random commits against a model. It picks the cases from the capability of the Store: for each of `state` and `identity`, what the feature does or that it is not there. The function that makes a driver is no longer async.
- f50e48d: A view knows from the start whether its viewer may write. `pages_open` answers `viewerAccess`, `mount` takes it as `access`, and a view reads it as `client.capability.access`. The document editor is read-only from the start for a viewer who may only read: `createDocSession` and `mountDocEditor` take `access`.
- 20dd03e: Suggestions that can be trusted. `merge` and `edit` of a `LiveModel` take who writes, as `by`, which the Store sets: an update that suggests in the name of someone else is refused with the code `not_author`. When two people accept and reject a suggestion at once, the decision that the Store has first stands for everyone, and the editor tells the other person. A row or a cell that someone brings back after a restore goes into its table.
  
  Who has another name since goes on with what they suggested. Who splits a block whose author takes back at once that it comes or goes is not refused. Letters that are said to be written again and read otherwise than those they name are refused, so nobody has words shown as somebody else's suggestion. Who undoes a decision so long after it that the Store cannot compare the words any more proposes them again in their own name. What a decision takes away goes also when somebody else moved its block meanwhile.

### Patch Changes

- d486130: A live model is told the largest update of its Store with each edit: `edit(document, { edit, maxUpdateBytes })`. The document model refuses an edit that makes a row of a table larger than that, with the code `row_too_large`. What a block says beside its text, such as the caption of a picture, is refused with `block_too_large`, and an editor does not write what would not fit.
- d293a76: `pages_render` takes a `viewport`, a `theme` and a `y`, all optional, and returns the size of the page with two kinds of diagnostics. `pages_export` is gone.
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
