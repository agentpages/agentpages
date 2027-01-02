# @agentpages/sqlite

## 0.1.0

### Minor Changes

- cfcef83: A viewer sees a change as soon as it is saved. `pages_heads` takes the heads the host knows as `after` and a `waitMs` of at most the new limit `maxWaitMs`, and the Store holds the request until the heads differ. Without them it answers at once, as before. The host lets the Store wait, asks only while the viewer can see the page, and no longer takes `intervalMs`.
  
  Every capability must now carry `maxWaitMs`. A Store needs the ports `wake` and `timers` and the limits `holds`, and `release()` ends what it holds. `createMemoryWake` is the `Wake` of one process, and `across` of the SQLite storage makes it one of all that open the file. A `Wake` that hangs or fails holds nothing up, and its failure is a `WakeRecord` for the `Logger`. `HostPorts` takes `now`, `sight` and `places`, so that one browser has at most 3 requests held, and the `host` of a `StoreLink` a signal that is aborted when the host gives a request up. `open` takes `wake` and `holds`, and the command `--max-wait`.
  
  A view that was hidden, or opened unseen, has every commit it missed as soon as it is shown: the host first sends it the last one, which shows it the gap.
  
  A Store keeps the last commit of every scope, whatever its age, so a view that comes back after a longer time than commits are kept still learns that it must list again.
  
  A view of a host with `liveChanges` no longer asks for `commits` every `syncIntervalMs`, only that long after a try that failed.
- 465ef2f: Add `@agentpages/sqlite`, a storage adapter that keeps a Store in one SQLite file through `node:sqlite`. Its locks are a queue of tickets in the database with a lease, so they hold across processes and a process that died frees them. `Clock` moves from the server to `@agentpages/storage`, which now says that a value is saved as it is when `put` is called. `storageSuite` gains the cases of copied values, and the conformance package gains `across`, which runs a suite over several connections, and `durableSuite` for a storage that several processes open. A `cursor` is printable ASCII, as the keys of a storage are: `PagingSchema` refuses any other, and the protocol gains `CURSOR_PATTERN`.

### Patch Changes

- 3723252: Add the command `agentpages`, and `run`, which it calls. It serves a Store kept in a data directory, its MCP server and the shell to this computer. The package no longer exports `SESSION_SCHEME` and `SESSION_STORAGE_KEY`.
  
  `@agentpages/sqlite` loads on a Node without SQLite, and fails there when it opens a file.
- Updated dependencies [cfcef83]
- Updated dependencies [465ef2f]
- Updated dependencies [3ab82cc]
- Updated dependencies [52c971a]
  - @agentpages/storage@0.1.0
