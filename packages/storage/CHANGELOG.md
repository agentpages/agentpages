# @agentpages/storage

## 0.1.0

### Minor Changes

- cfcef83: A viewer sees a change as soon as it is saved. `pages_heads` takes the heads the host knows as `after` and a `waitMs` of at most the new limit `maxWaitMs`, and the Store holds the request until the heads differ. Without them it answers at once, as before. The host lets the Store wait, asks only while the viewer can see the page, and no longer takes `intervalMs`.
  
  Every capability must now carry `maxWaitMs`. A Store needs the ports `wake` and `timers` and the limits `holds`, and `release()` ends what it holds. `createMemoryWake` is the `Wake` of one process, and `across` of the SQLite storage makes it one of all that open the file. A `Wake` that hangs or fails holds nothing up, and its failure is a `WakeRecord` for the `Logger`. `HostPorts` takes `now`, `sight` and `places`, so that one browser has at most 3 requests held, and the `host` of a `StoreLink` a signal that is aborted when the host gives a request up. `open` takes `wake` and `holds`, and the command `--max-wait`.
  
  A view that was hidden, or opened unseen, has every commit it missed as soon as it is shown: the host first sends it the last one, which shows it the gap.
  
  A Store keeps the last commit of every scope, whatever its age, so a view that comes back after a longer time than commits are kept still learns that it must list again.
  
  A view of a host with `liveChanges` no longer asks for `commits` every `syncIntervalMs`, only that long after a try that failed.
- 465ef2f: Add `@agentpages/sqlite`, a storage adapter that keeps a Store in one SQLite file through `node:sqlite`. Its locks are a queue of tickets in the database with a lease, so they hold across processes and a process that died frees them. `Clock` moves from the server to `@agentpages/storage`, which now says that a value is saved as it is when `put` is called. `storageSuite` gains the cases of copied values, and the conformance package gains `across`, which runs a suite over several connections, and `durableSuite` for a storage that several processes open. A `cursor` is printable ASCII, as the keys of a storage are: `PagingSchema` refuses any other, and the protocol gains `CURSOR_PATTERN`.
- 3ab82cc: Add the first part of the Store. `createStore` answers the pages and types tools and the host operation `pages_open` over six ports: storage, clock, ids, logger, rate limiter and schema compiler. It comes with a memory storage and an Ajv schema compiler. The protocol gains the `maxSchemaBytes` limit with `schemaProblem`, the `Opened` type, and the host operations with their schemas. The storage port has its own package of types, `@agentpages/storage`, and the protocol gains `Answer`, what a Store answers. The new conformance package holds the tests every Store and storage adapter must pass, and a storage decorator that fails where a test says.

### Patch Changes

- 52c971a: Add files to the Store: `files_put`, `files_get`, `files_list` and `files_delete` as tools and as view methods, when the capability has `files`. A file is stored as its `FileInfo` and its bytes, under its page. `storeSuite` gets the files cases, or the case that says files are not there, and `storageSuite` a case for bytes of 4 MiB. The `Value` of a storage documents that bytes may be as large as the largest file.
  
  `@agentpages/protocol` exports `isBase64`, which checks canonical base64 in linear time, in place of `BASE64_PATTERN`, which overflowed the stack on a blob of a few MiB. The `inputSchema` of `files_put` says that `blob` is a string with `contentEncoding: "base64"`. A request whose params throw while the Store reads them is answered `Internal` and logged.
