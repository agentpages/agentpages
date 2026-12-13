# @agentpages/sqlite

A `Storage` of [@agentpages/storage](../storage/README.md) that keeps a Store in one SQLite file. It uses `node:sqlite`, so it needs Node 22.16 or later and builds nothing.

```ts
import { openSqliteStorage } from "@agentpages/sqlite";

const storage = openSqliteStorage({ path: "pages.sqlite", clock, leaseMs: 30_000, retryMs: 50 });
```

Every process on one machine that opens the file shares the storage. `openSqliteStorage` creates the file when it does not exist, and throws when the file is not a storage of this version: not a database, a database of another program, or another version. It leaves such a file as it is. `close` closes the file.

`across(wake, { everyMs })` makes the `Wake` of one process that of every process that opens the file.

## How it works

- The file is in WAL mode. The commit of a run is synced to disk before `transact` resolves. The steps of the queue are not synced: a power loss may undo them, and then the lease frees the locks.
- A JSON object is saved as text and bytes as a blob. A row that holds anything else is not read. Keys are compared byte by byte, and a prefix is a range of keys, so `%` and `_` stand for themselves.
- Each read is one statement. A run holds no SQLite transaction: its writes are kept in memory and saved in one transaction at its end.
- Locks are a queue in the database. A run takes a ticket with its lock keys, and waits while a ticket before it has one of them. It looks again when a run of its own connection ends, and every `retryMs` for the runs of other connections.
- A ticket lasts `leaseMs` after the last step of its run, by the `clock`, so the locks of a process that died become free. A ticket number is never used again, so a run whose ticket is gone when it ends rejects and saves nothing. Choose a `leaseMs` longer than any run takes.
- All processes that open the file need one clock.
- A step that cannot get the write lock of the file within `leaseMs` rejects.
- A run that fails gives its ticket back. A ticket that cannot be given back lasts until its lease ends, and `transact` rejects with both errors.
- A wake is a row of its own table, added after the process told its own waiters. Every other process reads the new rows every `everyMs`, with one read however many wait, so it hears a wake that much later. It passes over its own rows, unless one of another process came before. The table keeps the last 10 000. A process that dies between a commit and its wake tells no other process of that commit: their held requests learn of it when they end.
- No test covers a power loss. The sync settings are checked by review.

## Where things are

| Folder | What it holds |
|---|---|
| `database` | The schema, and a write transaction |
| `rows` | The reads, and the writes of a run |
| `locks` | The queue of tickets, and the runs of this connection that wait |
| `wakes` | The wakes that processes share |
| `storage` | `openSqliteStorage` |
