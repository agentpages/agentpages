# @agentpages/server

The Store of the [agentpages protocol](../../spec/agentpages.md): what it does, without a transport. `@agentpages/mcp` puts it behind MCP.

## Create a Store

```ts
import { browserTimers } from "@agentpages/protocol";
import { ajvSchemaCompiler, createMemoryPresences, createMemoryStorage, createMemoryWake, createStore, unlimited } from "@agentpages/server";

const store = createStore(
  {
    storage: createMemoryStorage(),
    wake: createMemoryWake(),
    presences: createMemoryPresences({ timers: browserTimers, id: () => crypto.randomUUID() }),
    timers: browserTimers,
    clock,
    ids,
    logger,
    limiter: unlimited,
    compiler: ajvSchemaCompiler,
    models: new Map(),
  },
  { capability: { limits }, holds: { perPage: 100, total: 1000 }, baseUrl: "https://pages.example/p/", actorKey },
);

const answer = await store.call({ tool: "pages_publish", input, principal: { kind: "agent", subject: "alice" } });
```

`call` answers a tool call of an agent. `host` answers an operation a host runs for a viewer, and `view` a method a view calls on its host, both under the `requestId` the host chose. An `Answer` is a result, a failure of the spec, or `unknown-method` for what the Store does not have. `createStore` throws when its capability is not one of section 3 of the spec, its `baseUrl` is not a URL, or its `actorKey` is shorter than 32 bytes. `capability` is what the Store advertises, and `tools` the tools it lists. All the Store knows is in the storage. In memory it keeps the 1024 compiled schemas it used last, and which views are present.

This package has the pages tools, the types tools, `pages_open`, the comments tools and host operations, `pages_heads`, the state tools and methods, the document tools, the deck tools, the board tools, `identity/get`, the files tools and methods, and `presence_set`. The tools and methods of a feature exist exactly when the capability has the feature. Comments are no feature: every Store has them. A Store given a `renderer` advertises its limits as `render` and lists `pages_render`. `createStore` also throws when `maxRequestBytes` is below `maxHtmlBytes` or below the base64 length of `maxFileBytes` or of `maxUpdateBytes`, when `maxWaitMs` is not below `requestTimeoutMs`, or when the capability names a model that `models` lacks, or the two of decks without `decks`.

## Ports

A Store depends on nine interfaces, and on nothing else outside the protocol. With a tenth it renders pages, and with an eleventh it edits decks.

| Port | What it gives the Store | Adapter here |
|---|---|---|
| `Storage` | An ordered key-value store with transactions that are serial per lock key. Its types are [@agentpages/storage](../storage/README.md) | `createMemoryStorage` |
| `Clock` | The time. Its type is in `@agentpages/storage` | |
| `Wake` | That a page changed, for the requests it holds. Its type is in `@agentpages/storage` | `createMemoryWake`, for one process |
| `Presences` | Which views of each page are present, and what each shows | `createMemoryPresences`, for one process |
| `Timers` | When a held request is over. Its type is in `@agentpages/protocol`, and so is `browserTimers` | |
| `Ids` | Request ids, and the secret of a page's `url` | |
| `Logger` | Where log records go, and what a `Wake` failed with | |
| `RateLimiter` | Whether a request must wait | `unlimited` |
| `SchemaCompiler` | Whether a JSON Schema is valid, and whether data matches it | `ajvSchemaCompiler` |
| `Model` | What the bytes of a live collection mean. A map holds one for each name a type can declare. Its contract is its doc comment in `@agentpages/protocol` | |
| `Renderer` | A picture of a page, taken in a browser | |
| `DeckEditor` | What ops write to the documents of a deck, and what its views say. Its type is in `@agentpages/protocol` | `createDeckEditor` of [@agentpages/deck](../deck/README.md) |

Who makes a request is not a port but a value the transport passes: a `Principal`. Agents and viewers share one namespace of subjects. The page link a viewer presents is the `url` in the input of a host operation, or the `url` beside the params of a view method, and nowhere else. It names the page, and makes the viewer a link holder when it is the page's current one. What a view sends is never trusted to name a page. A `render` principal is the browser that renders one page: it reads that page whatever its access, changes nothing, and is anonymous to the page.

The `id` of a viewer is the HMAC-SHA-256 of the `pageId`, a slash and the subject under `actorKey`, as base64url. `identity/get`, commits and log records name a viewer by it. It is the same on one page, another on every other page, and another under another key, so keep the key secret and never change it. The log record of a request that names no page takes the `pageId` to be empty.

A new database is a new `Storage`, as [@agentpages/sqlite](../sqlite/README.md) is. Run `storageSuite` and `storeSuite` of [@agentpages/conformance](../conformance/README.md) against it.

## How a request is handled

Every request takes the same steps, in the order the spec gives its checks:

1. The principal and the `requestId` are checked, then the rate limiter is asked.
2. The params are validated, then checked for what a schema cannot say.
3. In one transaction that holds the lock of the page or type: the target is found, the caller's access is checked with `permits`, a repeat with the same params gets its first result again, the limits are checked, an `opId` that was used with other params is refused, and the operation runs.
4. A render, an export and a download make what they answer with under no lock. Those that wait in the [queue](src/render/queue.ts), one for each Store, run the transaction again when their turn comes, and go on with what it finds then.
5. One log record is written. A logger that throws loses the record and leaves the answer as it is.

An operation declares its target, the access it needs and its checks, and brings what it does. A state operation is declared once, and answers both as a tool that names its page by `pageId` and as a view method whose page is behind its link. Every state request holds the lock of its page, reads included, so a commit never interleaves with a publish, a delete or a list of the same page. A commit to a typed page compiles the schemas of the collections its puts name and no others, and only those the Store does not keep compiled.

A comments operation is declared once too, and answers as a tool of an agent and as a host operation for a viewer, who names the page by the `url` they present. A thread is saved once, under a key that sorts by when it was started and then by its id, which is the order of `comments_list`. A second row per thread, under its status, is what a list of one status pages through, and a third finds a thread by its id. Every start, reply and resolve also adds 1 to a count of the page, in the same transaction. The record of a remembered reply or resolve does not hold the thread: it holds how many entries the thread had and its status, and a repeat gets the stored thread cut back to that. A change says how its result is remembered and recalled, and one that says nothing has its whole result remembered.

`pages_heads` is one read of four rows under no lock: the page, the heads of the page scope and of the viewer's own scope, and the count of the comments. No writer waits for it.

## Held requests

A host says in `pages_heads` which heads it knows and how long the Store may hold the request. The Store then watches the lock of the page, and only once it is watched reads again, so it misses no change. A change that held the lock and may have been saved wakes it: it runs the whole read again, access included, and answers if the heads are new. No transaction is open while it waits, and a held request is one log record, written when it ends.

`holds` is how many requests one process holds, for a page and in all. One more than that is answered at once. A request also ends when the `signal` of its `HostCall` is aborted, which the transport does when the connection closes, and when `release()` is called, after which the Store holds no other.

A `Wake` may be another process, so nothing waits for it: a commit is answered before its wake is heard, and a held request ends on time while `watch` hangs. What a `Wake` throws or rejects with is logged as a `WakeRecord`, and counts as no wake: a request that cannot be watched is answered at once and gives its place back.

Rough: there is no limit for one viewer, so one person with many browsers can take every place of a page. Nobody is locked out by that: a page beyond the limits asks once a second.

Many processes over one storage need a `Wake` that reaches them all, as `across` of [@agentpages/sqlite](../sqlite/README.md) gives. With `createMemoryWake` alone, a held request learns of the change of another process when it ends.

A storage that fails, or a rate limiter whose promise rejects, makes the answer `Unavailable`. A stored record that is not what the Store saved, such as a page without an owner, is a defect. Anything else that is thrown is a defect: the answer is `Internal`, and the log record names the cause.

## Presence

Which views of a page are present is in `Presences` alone, never in the storage. A held `pages_heads` keeps its view there and watches the others, so presence needs no request and no connection of its own. A `presence_set` is one read of the page under no lock, and a change of the others wakes a held request without any read until its `nextMs` has passed: however fast a pointer moves, a view is answered at most once in that time, and a commit waits for none of it. `nextMs` grows with the views, so one page costs at most about 100 answers and 100 sets a second. While nothing happens a view in company costs one request in 8 seconds: that is how a Store learns that a browser vanished.

A person has at most 10 views of a page, and those nobody knows have half of `maxViews` together. So one guest can keep other guests out, and nobody who is signed in.

Many processes over one storage need a `Presences` that reaches them all. With `createMemoryPresences` alone, a view sees the views that asked the same process, and no others.

## Live documents

A commit folds each live document it changes, lets the model change it, and saves what the model returns. Every revision is two rows under its scope that are never deleted but with the page: `h/`, who made it and when and how its document is kept, and `b/`, the bytes of the update it brought, or of the whole state when the revision is a checkpoint. A revision is a checkpoint when it creates the document, and once 255 updates follow the last one, so a fold is one scan of at most 256 rows. A row `w/` says which caller first wrote under a name that the model finds in an update (LIVE-16), and is kept as long. A deleted document has its first row and no second, and is made again with another `session`.

`doc_edit` and `doc_read` name a tab, whose text is the document of `body` with its id. They read the tabs, the lists of choices and the people of the page in the same transaction, and give the model those names with the ops or the view, so chips are written and read under the names there are now. `me` is the viewer that the owner of the page is on it. `edit` and `read` of a `Store` are the ground of the tools that edit documents. An edit takes the same path as a commit, as an op whose update the model makes: inside the Store, `edited` in `src/live/edit.ts` runs it in the transaction of any request, and `shown` in `src/live/read.ts` reads.

A deck is many documents. `deck_edit` reads all of them, has the `DeckEditor` say what to write to each, and makes that one commit. What the text of an edit says is put together in [src/decks/edit.ts](src/decks/edit.ts) alone. What its slides look like is asked after the transaction, in [src/decks/look.ts](src/decks/look.ts): the record of the edit has the ids of the slides and never the answer.

## Files

A files operation is declared once, as a state operation is. A file is two rows under its page: its `FileInfo`, and its bytes as the storage takes them, so a list reads no bytes and deleting the page deletes its files with it. `maxFileBytes` is the largest value the storage must take. A put decodes the `blob` once, and what the Store remembers of it is the `FileInfo` alone. The Store keeps `name` and `mimeType` as they came and serves no file by URL.

## Exports and imports

`pages_export`, `agentpages/pages/download` and `doc_import` live in [convert](src/convert). `fileOf` makes the bytes of both an export and a download, only in formats the page's type lists in `exports` that its model makes, or as `pdf` with a renderer. An export saves them with the files operations; a download answers with them, so whoever reads the page may ask. An import reads a page file, lets the model make the text of a tab, and commits the tab and its text in one commit. A view exports and imports through its host with these same operations.

## Sweep

A files operation is declared once, as a state operation is. A file is two rows under its page: its `FileInfo`, and its bytes as the storage takes them, so a list reads no bytes and deleting the page deletes its files with it. `maxFileBytes` is the largest value the storage must take. A put decodes the `blob` once, and what the Store remembers of it is the `FileInfo` alone. The Store keeps `name` and `mimeType` as they came and serves no file by URL.

`sweep(limit)` deletes what is past its retention: the requests the Store remembers, `requestTimeoutMs` after `opRetentionSeconds`, and the commits of its logs but the last of each, `requestTimeoutMs` after `commitRetentionSeconds`. Nothing else expires. No request triggers it and it is not a tool: the deployment calls it on a timer. It clears at most `limit` of each of the two kinds, the oldest first, and resolves with how many it cleared: 0 means nothing is past retention now. A `limit` that is not a positive safe integer throws a `RangeError`. Any number of processes may call it at any time. When it rejects, the storage failed: call it again.

With every remembered request the Store writes a note of when, in the same transaction, under a key that sorts by time. A commit gets its note when the next one of its scope is saved, so the last one has none and a sweep never deletes it: it shows a view that comes back after a long time what it lacks. A sweep scans the oldest notes without a lock. Then, for each page or type, in one transaction under its lock, it reads the notes again with their rows, and deletes each note that is still there, with its row when the row was written when the note says. A request that was remembered again under the same `opId` was written at another time, and stays. The notes of a deleted page stay until a sweep deletes them. `state/commits` answers `ResyncRequired` when a commit is missing among those it would return.

## Where things are

| Folder | What it holds |
|---|---|
| `ports` | The interfaces above |
| `access` | `Principal`, the access table, and who a log record names |
| `pipeline` | The steps of a request, shared by every operation, and the sweep |
| `presence` | `presence_set`, and what a held request knows of the others |
| `holds` | The requests that wait, and the limit of them |
| `convert` | Files made of a page |
| `pages`, `types`, `state`, `identity`, `files`, `comments`, `render` | The operations, and the keys and records of what they store |
| `documents` | What `doc_edit` and `doc_read` answer, over `live` |
| `decks` | What `deck_edit` and `deck_read` answer, over the `DeckEditor` |
| `boards` | What `board_edit` and `board_read` answer, over `live` |
| `ops` | The table of operations, and `createStore` |
| `memory`, `schema` | The adapters |
