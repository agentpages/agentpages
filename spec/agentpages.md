# agentpages protocol

Version 0.1 (draft). The key words MUST, SHOULD and MAY are used as in RFC 2119.

A tag such as `[STATE-3]` identifies one requirement. Every tag is proven by a test that names it, or is listed in [untested.txt](untested.txt).

## 1. Scope

agentpages adds three things to [MCP Apps](https://modelcontextprotocol.io/seps/1865-mcp-apps-interactive-user-interfaces-for-mcp):

1. **A View extension** (section 4): methods a page calls on its host for shared state, viewer identity and files.
2. **A Store** (section 5): an MCP server through which agents publish, version, share and discuss pages.
3. **Types** (section 6): reusable editors, such as a document or a slide deck, whose content is structured data that people and agents edit together.

A page is an MCP Apps View. Everything MCP Apps already defines is used unchanged and is not redefined here. The MCP Apps text this version was written against is pinned in [upstream.json](upstream.json).

| Need | MCP Apps mechanism |
|---|---|
| Lifecycle, sandbox, CSP, permissions | `ui/initialize`, `ui/notifications/initialized`, `ui/resource-teardown`, `_meta.ui.csp`, `_meta.ui.permissions` |
| Model calls from the page | `sampling/createMessage` |
| Opening a link | `ui/open-link` |
| Saving a file to the viewer's device | `ui/download-file` |
| Sending an action to the chat | `ui/message`, `ui/update-model-context` |
| Checking that a view is alive | `ping` |

A view opened from a page `url` was started by no tool call. Its host sends no `ui/notifications/tool-*`, and `hostContext` has no `toolInfo`. `[EXT-6]`

## 2. Model

The words of this spec, such as page, document and viewer, are defined in the [glossary](glossary.md).

Because the Store is the single owner of data, a write through a view is visible to Store tools and the reverse. The wire interface between a host and its Store is not part of 0.1 (section 10).

### 2.1 Common rules

- Ids (`collection`, document `id`, file `id`, `typeId`, a `topic`, an export `format`, a `part`, `requestId`, a `frame`, and every id the Store chooses) match `^[A-Za-z0-9_-]{1,128}$`. `[COMMON-1]`
- A `pageId`, an `opId` and a `viewId` are UUIDs chosen by the caller, written in lowercase as `8-4-4-4-12` hexadecimal digits. `[COMMON-2]`
- Timestamps are real UTC dates and times, written as `YYYY-MM-DDTHH:mm:ss.sssZ`. `[COMMON-3]`
- Every `limit` is 1 to 100 and defaults to 100. A method that takes `cursor?` returns `nextCursor` exactly when more items exist. A `cursor` is opaque: the caller sends back a `nextCursor` unchanged, with the same other parameters. A cursor is printable ASCII. `[COMMON-4]`
- A request is checked in this order, and the first check that fails decides the error: it is well formed (`InvalidParams`); the page or type it names exists, unless the request creates it (`NotFound`); the caller has access (`Forbidden`); the viewer is signed in where that is required (`Unauthenticated`); it is within the limits (`LimitExceeded`). An `InvalidParams` that depends on what the Store holds is decided after the limits and before `Conflict`. A limit that depends on what the Store holds is decided after that `InvalidParams` and before `Conflict`. `[COMMON-5]`
- Every number in a request, a result or an advertised capability is an integer from 0 to 2^53 − 1, but for a coordinate of a board, which may be below 0 (BOARD-10). In a layout finding (section 5.5), `x` and `y` may be under 0, and `ratio` and `least` may have a decimal. `[COMMON-6]`
- `title`, `name` and `mimeType` are 1 to 255 characters. `description` and `quote` are at most 1024. `body` and a text of `guides` are at most 65536. A character is a Unicode code point. `[COMMON-7]`
- Base64 uses the standard alphabet with padding (RFC 4648, section 4), in canonical form: unused bits are zero. `[COMMON-8]`
- A value that breaks a rule of this section returns `InvalidParams`. `[COMMON-9]` So does every request of a viewer whose `name`, as they signed in, breaks COMMON-7. The `message` says so, and no other viewer is affected.

## 3. Extension identifier

The extension is `io.github.agentpages/agentpages`, following the MCP extension naming rule (SEP-2133). Its view methods use the prefix `agentpages/`.

```json
{
  "io.github.agentpages/agentpages": {
    "version": "0.1",
    "limits": {
      "requestTimeoutMs": 30000,
      "maxWaitMs": 25000,
      "syncIntervalMs": 30000,
      "maxHtmlBytes": 1048576,
      "maxSchemaBytes": 65536,
      "opRetentionSeconds": 86400,
      "commitRetentionSeconds": 604800,
      "maxThreadEntries": 100,
      "maxRequestBytes": 16777216
    },
    "state": { "maxDocumentBytes": 262144, "maxUpdateBytes": 262144, "maxLiveBytes": 33554432, "maxOpsPerCommit": 2000, "liveChanges": true, "models": ["prose"] },
    "identity": {},
    "files": { "maxFileBytes": 10485760 },
    "presence": { "maxDataBytes": 1024, "maxViews": 100 },
    "render": { "maxWidth": 1568, "maxHeight": 1568, "settleTimeoutMs": 10000 },
    "frames": {}
  }
}
```

- A Store advertises this object under `capabilities.extensions`. `[EXT-1]`
- The numbers above are examples. Each Store chooses its own and advertises them. `[EXT-5]`
- A host advertises the same object, without `render`, in the `ui/initialize` result under `hostCapabilities.experimental`. `frames` is the host's own: a host advertises it exactly when it shows pages in frames of a view (section 4.8), whatever its Store advertises. `[EXT-2]`
- `state`, `identity`, `files`, `presence`, `render` and `frames` are features. A feature is available exactly when its key is present. `[EXT-3]`
- A host MUST answer a method of an absent feature with JSON-RPC error `-32601`. `[EXT-4]`
- A view and a host send `protocolVersion` `2026-01-26`. `[EXT-7]`
- A host sends `ui/resource-teardown` with params `{ reason: string }`. A view ignores `reason`. `[EXT-8]`
- A host advertises `openLinks` and answers `ui/open-link` with `{}` when its `url` is an absolute `https:`, `http:` or `mailto:` URL with no username and no password, and with `InvalidParams` otherwise. It opens the link as section 8 says. `[EXT-9]`
- A host's object also has `access`, the `viewerAccess` of `Opened` (section 5.6): `"read"` when the viewer may only read the page as the view starts, `"write"` otherwise. `[EXT-10]`

## 4. View extension

All messages are JSON-RPC 2.0 over the MCP Apps `postMessage` transport.

- The sender of a request chooses its `id`, and each direction has its own ids. An answer carries the `id` of its request. `[RPC-1]`
- A message that is not a JSON-RPC 2.0 request, notification or answer is dropped. `[RPC-2]`
- An answer to a request that is no longer pending is ignored. `[RPC-3]`
- A closed side sends nothing more. `[RPC-4]`

### 4.1 State

JSON documents owned by the page and kept across its versions. Every change is a commit in an ordered log, which makes live updates, reconnection and retries one mechanism.

```ts
type Scope = "page" | "viewer";

type Actor = { kind: "viewer"; id: string } | { kind: "anonymous" } | { kind: "agent" };

interface Document {
  collection: string;
  id: string;
  data: Record<string, unknown>;
  revision: number;
  updatedAt: string;
  updatedBy: Actor;
  state?: string;
}

type Op =
  | { op: "put"; collection: string; id: string; data: Record<string, unknown>; ifRevision?: number }
  | { op: "delete"; collection: string; id: string; ifRevision?: number }
  | { op: "merge"; collection: string; id: string; update: string }
  | { op: "restore"; collection: string; id: string; revision: number; ifRevision: number };

interface Change {
  collection: string;
  id: string;
  revision: number;
  document: Document | null;
  update?: string;
  notices?: string[];
}

interface Commit {
  seq: number;
  opId: string;
  at: string;
  by: Actor;
  changes: Change[];
}

interface Committed {
  scope: Scope;
  commit: Commit;
}

interface Revision {
  revision: number;
  at: string;
  by: Actor;
  deleted: boolean;
}
```

| Id | Method | Params | Result |
|---|---|---|---|
| `[STATE-1]` | `agentpages/state/get` | `{ scope, collection, id, revision? }` | `{ document: Document \| null, state?: string }` |
| `[STATE-2]` | `agentpages/state/list` | `{ scope, collection, cursor?, limit?, states? }` | `{ documents: Document[], seq: number, nextCursor?: string }` |
| `[STATE-3]` | `agentpages/state/commit` | `{ scope, opId, ops: Op[] }` | `{ commit: Commit }` |
| `[STATE-4]` | `agentpages/state/commits` | `{ scope, since, limit? }` | `{ commits: Commit[], seq: number }` |
| `[LIVE-1]` | `agentpages/state/history` | `{ scope, collection, id, cursor?, limit? }` | `{ revisions: Revision[], nextCursor?: string }` |

**Scopes**

- `page` scope documents are shared by every viewer of the page. `[STATE-5]`
- `viewer` scope documents are private to the current viewer. `[STATE-6]`
- `viewer` scope with an anonymous viewer returns `Unauthenticated`. `[STATE-7]`
- `by` and `updatedBy` name who made the change. `[STATE-8]`

**Commits**

- `commit` applies all of its ops or none of them. `[STATE-9]`
- A page has one log for its `page` scope and one for each viewer's `viewer` scope. A successful commit gets the next `seq` of its log, starting at 1, with no gaps. `[STATE-10]`
- A `put` replaces the whole document. `[STATE-11]`
- A `delete` of a missing document by a view changes nothing and produces no `Change`. By an agent it returns `NotFound` (STORE-13). `[STATE-12]`
- A commit whose ops change nothing still succeeds and takes a `seq`. `[STATE-13]`
- Ops apply in the order given. `[STATE-23]`
- A commit with more than `maxOpsPerCommit` ops, or with two ops on the same document, returns `InvalidParams`. `[STATE-14]`
- `data` larger than `maxDocumentBytes`, measured as UTF-8 JSON without whitespace, returns `LimitExceeded`. `[STATE-15]`

**Revisions**

- Each `(scope, collection, id)` has a revision counter that starts at 0 and never resets. Every `put`, and every `delete` of an existing document, increases it by 1. A document created after a delete continues the count. `[STATE-16]`
- An op with `ifRevision` succeeds only if the counter equals it. Otherwise the whole commit returns `Conflict`. `ifRevision: 0` instead means the document does not exist now. `[STATE-17]`

**Reading**

- `list` orders by `id`, ascending by code point. `seq` is a log position the response is at least as new as. `[STATE-18]`
- `commits` returns up to `limit` commits with `seq` greater than `since`, in order, and the current `seq`. A `since` greater than the current `seq` returns `InvalidParams`. `[STATE-19]`
- A commit is kept while it is the last of its scope, whatever its age, and while it is at most `commitRetentionSeconds` old. `commits` with a `since` before a commit that is no longer kept returns `ResyncRequired`, whether or not the Store still holds it. `[STATE-20]`

**Live changes**

If `liveChanges` is `true`, the host sends each `page` scope commit to every open view of the page, and each `viewer` scope commit to every open view of that viewer on the page, including the view that made it. The params of the notification are a `Committed`. `[STATE-21]`

```json
{ "method": "agentpages/state/committed", "params": { "scope": "page", "commit": { "seq": 4, "opId": "…", "at": "…", "by": { "kind": "agent" }, "changes": [] } } }
```

A commit can arrive more than once or out of order, and one before the last may not arrive at all: while the viewer can see the page, the host sends the last one until it has (HOST-8). A view MUST apply commits in `seq` order, ignore a `seq` it has already applied, and fetch any gap with `commits`. `[STATE-22]`

### 4.2 Live documents

A type can declare a collection live, under a model (section 6). The rules below apply to that collection in the `page` scope. A live document holds a state instead of JSON: clients send updates, and the updates of several people merge. The model says what the bytes of a state and of an update mean.

- The `data` of a live document is `{}`. `get` returns its state as `state`, `list` with `states: true` returns that of each document as the `state` of the document, and nothing else returns it. `get` of a deleted document returns `document: null` and its `state`. `update` and `state` are base64. `[LIVE-2]`
- A `merge` merges `update` into the document, which it creates if there is none. Updates that merge in another order leave the same state. `[LIVE-3]`
- A `put` into a live collection, and a `merge` or a `restore` into any other, returns `InvalidParams`. `[LIVE-4]`
- A `merge` whose `update` the model cannot read, or that builds on an update the document does not hold, returns `InvalidParams`. `[LIVE-5]`
- A `merge` that brings nothing new, or a `restore` of what the document already holds, changes nothing and produces no `Change`. `[LIVE-6]`
- The `Change` of a `merge`, a `restore`, or a `delete` of a live document carries an `update`, and no other does. Whoever holds the document as the revision before left it merges `update` to hold it as this one leaves it. `[LIVE-7]`
- A model may repair what a change would leave, in the same commit. The `update` then includes the repair, and `notices` says in words what was repaired. A model may also say there what of an update has no effect. Without either there are no `notices`. `[LIVE-8]`
- A `restore` makes the document what `revision` left it, as a new revision. It brings a deleted document back. A delete and a restore are edits of the one state. What neither had seen stays. `[LIVE-9]`
- Every revision is kept for as long as the page: after its commit is no longer kept, and after its document is deleted. `history` returns them newest first. `deleted` says that the revision deleted the document. `[LIVE-10]`
- `get` with a `revision` returns the document as that revision left it. A `revision` that is not in the history, or that deleted the document, returns `NotFound` from `get` and from `restore`, which decides it where it decides an `InvalidParams` of section 2.1 that depends on what the Store holds. A document that is not live has no history. `[LIVE-11]`
- An `update` of more than `maxUpdateBytes` bytes returns `LimitExceeded`. A view that has more to save saves it in several updates, oldest first, and writes a change that would be larger as several. `[LIVE-12]`
- A view cuts a change only where the document is whole on its own after each update, and one undo takes all of them back. After each update of a move, or of its undo or redo, every letter that moves is in the document. A part that cannot be cut, and may be larger than `maxUpdateBytes`, is not written: the view tells the person, who goes on writing. `[LIVE-18]`
- A commit that would leave a state of more than `maxLiveBytes` bytes returns `LimitExceeded`. A Store may take the bytes it keeps of a document since its last state for the size of the state. It measures the state before it refuses. `[LIVE-13]`
- A view that follows a live document lists its collection and then gets the document, and starts from the `seq` of that list (REL-14). One that follows all documents of a collection lists them with their states instead, so that it needs no request for each. It ignores every `Change` up to the revision it got and merges the `update` of each later one. `[LIVE-14]`
- A model may say under which names an update writes. A `merge` that brings something new under a name that another caller wrote under first in that document returns `InvalidParams` with the `code` `writer_taken`, and so nobody writes as someone else. A caller is who an `opId` belongs to (REL-29). `[LIVE-16]`
- A Store tells the model who writes: a viewer by the `id` and the `name` that `identity/get` returns, an agent by the `id` `agent`, and an anonymous viewer by `anonymous`. What an agent sends never says it. A `merge` that writes in the name of someone else returns `InvalidParams` with the `code` `not_author`. `[LIVE-17]`
- A page of a `list` with `states: true` has at least one document if any is left, and ends before the document whose state would take the states of the page beyond `maxLiveBytes` bytes. `[LIVE-19]`

### 4.3 Identity

```ts
interface Viewer {
  id: string;
  name?: string;
}
```

| Id | Method | Params | Result |
|---|---|---|---|
| `[IDENT-1]` | `agentpages/identity/get` | `{}` | `{ viewer: Viewer \| null }` |

- `viewer` is `null` for an anonymous viewer. `[IDENT-2]`
- `id` is opaque. It MUST be the same for the same person on the same page for as long as the page exists, and MUST differ for that person on another page. It is the `id` of that viewer's `Actor` in commits. `[IDENT-3]`
- `id` MUST NOT be computable without a secret of the Store. `[IDENT-5]`
- A host MUST NOT expose any other field through this method. `[IDENT-4]`

### 4.4 Files

Binary files owned by the page and shared by every viewer.

```ts
interface FileInfo {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  updatedAt: string;
  updatedBy: Actor;
}
```

| Id | Method | Params | Result |
|---|---|---|---|
| `[FILES-1]` | `agentpages/files/put` | `{ opId, id, name, mimeType, blob }` | `{ file: FileInfo }` |
| `[FILES-2]` | `agentpages/files/get` | `{ id }` | `{ file: FileInfo, blob: string }` |
| `[FILES-3]` | `agentpages/files/list` | `{ cursor?, limit? }` | `{ files: FileInfo[], nextCursor?: string }` |
| `[FILES-4]` | `agentpages/files/delete` | `{ opId, id }` | `{}` |

- `blob` is base64, as in MCP `BlobResourceContents`. `size` is the decoded length in bytes. `[FILES-5]`
- `put` replaces any file with the same `id`. `[FILES-6]`
- A file whose `size` exceeds `maxFileBytes` returns `LimitExceeded`. `[FILES-7]`
- `get` of a missing file returns `NotFound`. `[FILES-8]`
- `delete` of a missing file succeeds for a view. `files_delete` returns `NotFound` (STORE-13). `[FILES-9]`
- `list` orders by `id`, ascending by code point. `[FILES-10]`
- A view may put an empty file. `files_put` refuses one (STORE-10). A Store does not interpret `name` or `mimeType`, and serves no file by URL: a view builds a `blob:` or `data:` URL from `get`. `[FILES-11]`

A model of a live collection may turn its documents into files and back. These methods use it, in the Store.

| Id | Method | Params | Result |
|---|---|---|---|
| `[FILES-12]` | `agentpages/pages/export` | `{ opId, fileId, name, format, part?, notes? }` | `{ file: FileInfo, losses: string[] }` |
| `[FILES-13]` | `agentpages/doc/import` | `{ opId, fileId, id, name? }` | `{ seq: number, revision: number, notices: string[] }` |
| `[FILES-18]` | `agentpages/pages/download` | `{ format, part?, notes? }` | `{ blob, mimeType, losses: string[] }` |

- A Store has `export` and `download` exactly when it advertises `files` and `state`, and `import` when its `state` has the model `prose` too. `[FILES-14]`
- `export` saves as the file `fileId`, under the rules of `put`, the file the model makes of `part` of the page as it is now, with the `mimeType` that the type declares for `format`. A part of a document is a tab, `main` without `part`. `losses` says, in words for a person, what the file could not carry. Where the Store advertises `render` (section 5.5), `pdf` is a format of every page, and `png` of a page whose view lays it out (VIEW-21): a ZIP of a PNG of each sheet. A format of the type's `exports` that no model makes, the view of the page makes in the renderer, when the Store asks it with `export` (VIEW-5). `notes: true` asks for a `pdf` with what is written beside the parts. Any other `format`, `png` of a page that its view does not lay out, or `notes` with a format other than `pdf`, returns `InvalidParams`. `[FILES-15]`
- `download` answers with the bytes that `export` would save, and changes nothing. It needs read access, which is checked again when its turn comes (RENDER-26): the file is of the page as it is then. A file larger than `maxFileBytes` returns `LimitExceeded`. `[FILES-19]`
- A file holds only what the viewer who asks for it sees of the part: no comments, no earlier or deleted text, no other part, and not who wrote what. A mention is `@` and the name that the viewer sees, the owner's too, or `@someone` where they see none. `[FILES-20]`
- The model `prose` makes `md`, Markdown with tables, tasks and footnotes, where each chip is its label, and `docx`, a Word file, whose times are when the text last changed. The same page gives the same bytes. `[FILES-16]`
- `import` makes, in one commit, the tab `id`, named `name` or else the name of the file `fileId` without its extension, after every other tab, and its text of the Word file. `notices` says what the text could not carry. A tab that exists returns `Conflict`, a missing file `NotFound`, and a file that is not a Word file `InvalidParams`. `[FILES-17]`

### 4.5 Requests to the view

These go from the host to the view. A page that shows documents one at a time, such as a deck showing one slide, lets its host ask for a particular one. The request belongs to no feature: a view that does not implement it answers `-32601`.

| Id | Method | Params | Result |
|---|---|---|---|
| `[VIEW-1]` | `agentpages/view/reveal` | `{ collection, id }` | `{}` |
| `[VIEW-13]` | `agentpages/view/inspect` | `{ parts }` | `Inspection` |
| `[VIEW-20]` | `agentpages/view/print` | `ViewPrintParams` | `Printout` |
| `[VIEW-5]` | `agentpages/view/export` | `{ format, part? }` | `{ blob, losses: string[] }` |

- The element that shows a document carries the attribute `data-agentpages-doc="<collection>/<id>"`. `[VIEW-2]`
- A view answers `reveal` only once that element is present and visible. If it cannot show the document, it answers `NotFound`. `[VIEW-3]`
- A host's request to a view has a JSON-RPC `id` that is an id of section 2.1. A view's error carries it as `requestId`. `[VIEW-8]`
- A host that gets no answer to `reveal` within `requestTimeoutMs` treats it as failed. `[VIEW-9]`
- `inspect` names parts of the page by id, such as slides, at most 100. The view shows each of them alone, as large as it fits, says what looks wrong on it, and keeps the last one on screen. `reports` has a `PartReport` (section 5.5) for each part that is there, in the order asked for, and `parts` the ids of the first 100 parts there are. Each part is drawn as one commit to the `page` scope left it, and `seq` is the `seq` of that commit, or 0 when there is none. `[VIEW-14]`
- `print` lays the page out for a file: one part a sheet, each sheet of the same size, one under the other from the top left corner, and nothing else. Without `part` these are the parts that a person is shown, in order. A part that is named is laid out whatever it is, and alone. `notes` adds what is written beside the parts. The view answers once all of it is drawn, as one commit left it. `[VIEW-21]`
- `export` makes a file of the page in a format of its type's `exports`, of the part that it names, or of all of the page. `blob` is its bytes, and `losses` says what it could not carry, as in `export` of section 4.4. A view that cannot make the file, such as of a part it does not have, fails the request. `[VIEW-6]`

```ts
/** What to lay a page out for. */
type ViewPrintParams = { as: "pdf"; part?: string; notes?: true } | { as: "png"; part?: string };

interface Printout {
  seq: number;                                  // as in an Inspection
  parts: string[];                              // the ids of the first 100 parts there are
  sheets: string[];                             // the ids of the parts that are laid out, in order
  sheet: { width: number; height: number };     // the size of every sheet, in px
  losses: string[];                             // what the file does not show, each in words for a person
}
```

There are at most 1,000 `sheets`, each with sides of 1 to 4,096 px, and at most 20 `losses` of at most 1,000 characters.

### 4.6 Errors

A failed view method returns a JSON-RPC error with one of these codes and this `data`. `[ERR-1]`

```ts
interface ErrorData {
  requestId: string;
  message: string;
  retryable: boolean;
  retryAfterMs?: number;
  opIndex?: number;
  code?: string;
  current?: string;
  topic?: string;
}
```

| Name | Code | Retryable | Meaning |
|---|---|---|---|
| `NotFound` | `-32050` | no | The thing does not exist. |
| `Conflict` | `-32051` | no | The request was based on stale data. Read again, then decide. |
| `Unauthenticated` | `-32052` | no | The viewer is anonymous and must not be. |
| `Forbidden` | `-32053` | no | The caller may not do this. |
| `LimitExceeded` | `-32054` | no | The request is too large, or a quota is used up. |
| `Unavailable` | `-32055` | yes | A temporary failure. The outcome is unknown. |
| `RateLimited` | `-32056` | yes | Too many requests. Carries `retryAfterMs`. |
| `ResyncRequired` | `-32057` | no | The commit log no longer reaches `since`. List again. |
| `InvalidParams` | `-32602` | no | The request is malformed. |
| `Internal` | `-32603` | no | A defect. Logged with its cause. |

- `retryable` MUST equal the table. `[ERR-2]`
- `message` lets whoever reads only it make the next call: which field is wrong, by its path, what came in it (at most 60 characters), what is allowed, and what to send or call. It names every problem of a request at once, up to 20, and for an id, a name or a field that is not there those that are. It never has the text of a validator or an exception. `opIndex` is the position of the first failing op in a commit. `[ERR-3]`
- `message` of `Unavailable` and `Internal` says that the request is not at fault, and whether to repeat it. That of `Internal` has the `requestId`. `[ERR-6]`
- `code` names the rule a request broke, where a section of this spec names its rules, and `current` is what is there now, where that helps to decide again. `[ERR-4]`
- `topic` names the guide of the page's type that teaches the rule `code` names (section 6). `[ERR-5]`

### 4.7 Presence

Which views of a page are open now, and what each shows the others, such as a pointer or a selection. It is of the moment: nobody can ask what it was.

```ts
interface Present {
  key: string;
  name: string;
  data: Record<string, unknown>;
}
```

Both messages are notifications.

| Id | Notification | Params | To |
|---|---|---|---|
| `[PRESENCE-1]` | `agentpages/presence/set` | `{ data }` | host |
| `[PRESENCE-2]` | `agentpages/presence/others` | `{ others: Present[] }` | view |

- A view is present from its first `set`. One that never sets is not present, and others do not learn that it watches: a page that shows who is here sets `{}` when it starts. `data` is a JSON object that only the page understands, and replaces what the view set before. `[PRESENCE-3]`
- `others` is every other view of the page that is present, and never the view it is sent to. A host sends it whenever it changes, and an empty one while it cannot reach its Store. `[PRESENCE-4]`
- Whoever may read the page may set and see presence. A render does neither. `[PRESENCE-5]`
- A view is there while its host has a request for it held, and for 5 seconds after any request for it ended. After one that the Store held for 5 seconds or more, and that its host did not give up, it is 2 seconds. With HOST-23, others so see a view for at most 10 seconds after its browser vanished. `[PRESENCE-6]`
- `data` of more than `maxDataBytes` as UTF-8 JSON, and a view more than `maxViews` on one page, get `LimitExceeded` and change nothing. A signed-in viewer is present with at most 10 views of a page, those that came last: one more takes the place of their oldest, which gets `LimitExceeded` when it sets again. Viewers who are not signed in cannot be told apart, so together they have half of `maxViews`, and at least one. `[PRESENCE-7]`
- `key` is an id the Store makes of the page and the view. It is the same while the view is present, another for every view and on every page, and MUST NOT be computable without a secret of the Store. `[PRESENCE-8]`
- `name` is the `name` by which the threads of the page show the viewer (section 5.4), and `Guest` for a viewer who has none there. `[PRESENCE-9]`
- The Store alone says `key` and `name`. What `data` says of them is only data, and as untrusted as any other view. `[PRESENCE-10]`
- Presence is in no document, commit, `seq` or log record, and a Store saves none of it. `[PRESENCE-11]`

A page that is hidden, such as in a background tab, SHOULD set `data` without a pointer. Its view stays present as HOST-25 says.

Several processes that are one Store share presence as their deployment lets them. Without that, each shows the views whose hosts it answers.

### 4.8 Frames

A view shows another page, such as a document showing a chart that is a page of its own, in a frame inside it. The host opens that page by its link for the same viewer, who gets what the link gives them and no more, and serves the page in the frame as it serves any view. The view only passes the messages of the frame along.

```ts
interface FramesOpenResult {
  frame: string;
  src: string;
  title: string;
  access: "private" | "link-read" | "link-write";
}

interface FrameMessage {
  frame: string;
  message: unknown;
}
```

| Id | Method | Params | Result |
|---|---|---|---|
| `[FRAME-1]` | `agentpages/frames/open` | `{ url }` | `FramesOpenResult` |

The `url` that a view asks for is at most 2048 characters. `[FRAME-7]`

The view sends each message that the frame posts to the host as a notification whose params are a `FrameMessage`. `[FRAME-2]`

```json
{ "method": "agentpages/frames/send", "params": { "frame": "…", "message": {} } }
```

The host sends each message to the frame to the view the same way. `[FRAME-3]`

```json
{ "method": "agentpages/frames/receive", "params": { "frame": "…", "message": {} } }
```

- The host opens `url` as `pages_open` does for the viewer, and answers with its error when that fails: `NotFound` for a page that is gone, `Forbidden` for one that is not shared with the viewer or a link that no longer works. `[FRAME-4]`
- `src` loads the page at its own origin, under its own policy, which lets the view's origin frame it. A view puts it in an iframe with the sandbox of a host's own frames and no `allow`. `[FRAME-5]`
- The view passes each message that the frame posts, and only those, as `send`, and posts the `message` of each `receive` to the frame, at the origin of `src`. The host serves the page in the frame as a view of its own, over those messages, without frames of its own, and stops when the view is torn down. `[FRAME-6]`
### 4.8 Threads in a view

A host that shows the threads of a page (section 5.4) beside a view tells it which threads on its words are open, and the view tells the host what the viewer chose on them. These are notifications. They belong to no feature.

```ts
interface ViewThreads {
  open: string[];
  selected?: string;
  tab?: string;
}

interface CommentsCompose {
  anchor: DocLetters;
  tab?: string;
  quote: string;
}

interface CommentsSelect {
  threadId: string;
}
```

```json
{ "method": "agentpages/view/threads", "params": { "open": ["3f2b8c1e-9a4d-4e7b-8c2a-5d6f7a8b9c0d"] } }
```

```json
{ "method": "agentpages/comments/compose", "params": { "anchor": { "chars": ["k3f9a.12", "k3f9a.17"] }, "quote": "Friday" } }
```

```json
{ "method": "agentpages/comments/select", "params": { "threadId": "3f2b8c1e-9a4d-4e7b-8c2a-5d6f7a8b9c0d" } }
```

- A host sends `agentpages/view/threads` with the ids of the open threads that have an `anchor`, and the thread the viewer chose as `selected` with the `tab` its words are in, after it listed the threads and whenever the viewer chooses another. A view shows the words, blocks and cells of the open threads, and those of `selected` most, in whose `tab` it goes to them, and offers commenting only once it got this notification. `[VIEW-10]`
- A view sends `agentpages/comments/compose` with the letters, the block or the cell that a viewer chose to comment on, by their ids (section 6.1), and the `tab` they are in, once every letter it shows them in is saved. The host lets the viewer write the comment, and starts its thread with that `anchor` and `tab`. `[VIEW-11]`
- A view sends `agentpages/comments/select` when the viewer chooses the words of a thread. The host shows that thread. `[VIEW-12]`

## 5. Store

The Store is an MCP server. MCP is the only agent interface.

- Every Store tool MUST declare `_meta.ui.visibility: ["model"]`, so that no view can call it. `[STORE-1]`
- A tool returns its output as `structuredContent`, and the same JSON as one text content block. `[STORE-2]`
- A failure returns `isError: true` with `structuredContent` of `{ "error": "<Name>" } & ErrorData`, using the names of section 4.6, and one text content block with the `message`, followed by `current` where there is one. `[STORE-3]`
- Store tools declare no `outputSchema`. `[STORE-4]`
- Every tool that changes anything takes an `opId`. `[STORE-5]`
- A transport refuses a request body larger than `maxRequestBytes` with HTTP 413, before the Store and outside the order of section 2.1. `[STORE-6]`
- `maxRequestBytes` is at least `maxHtmlBytes`, and at least the base64 length of a file of `maxFileBytes` bytes and of an update of `maxUpdateBytes` bytes. `[STORE-7]`
- What holds for every tool is said once, in the `instructions` of MCP's `initialize` result: how to choose a `pageId` and an `opId`, how to repeat a call, what to do after a refusal, and how to read on from a `nextCursor`. `[STORE-8]`
- The input of a tool is closed, at every depth: a field the tool does not have returns `InvalidParams`, and VER-1 does not apply. The `inputSchema` says so with `additionalProperties: false`. Nothing is converted: a number in quotes is not a number, and `null` is not a field left out. `[STORE-9]`
- A list of ops, topics or blocks with nothing in it returns `InvalidParams`, as do an empty `blob` and text that has to say something and is blank. A `mimeType` has a type and a subtype, and each domain of a `csp` is an origin without a path, or `https://*.` and a domain. `[STORE-10]`
- A call of a tool that is not there, or whose `arguments` are no object, returns a failed tool result with `InvalidParams`, not a JSON-RPC error. So does a Store that throws, with `Internal`. `[STORE-11]`
- A `cursor` that this tool did not return for the same other input returns `InvalidParams`. `[STORE-12]`
- To an agent, what its input names and is not there is an error, also where a view gets an empty answer: `NotFound` for a document, a file or a history, and `InvalidParams` for a collection that the type of the page does not declare. `state_get` of a document that is not there still returns `null`. `[STORE-13]`

### 5.1 Access

A page's `access` is `private`, `link-read` or `link-write`. With a link setting, anyone who has the page's `url` is a link holder.

| Id | Actor | `private` | `link-read` | `link-write` |
|---|---|---|---|---|
| `[ACCESS-1]` | Owner, through Store tools | everything | everything | everything |
| `[ACCESS-2]` | Any other MCP principal | `Forbidden` | `Forbidden` | `Forbidden` |
| `[ACCESS-3]` | Owner, as a viewer | read and write | read and write | read and write |
| `[ACCESS-4]` | Link holder | nothing | read | read and write |

- Read covers opening the page, reading its `page` scope state, files and comments, and downloading a copy of it. Write adds changing `page` scope state and files, and commenting. `[ACCESS-5]`
- A signed-in viewer with read access can read and write their own `viewer` scope state. `[ACCESS-6]`
- Access does not depend on whether a viewer is anonymous. `[ACCESS-7]`

- A link holder is a viewer who presents the page's current `url`, which contains a secret. Setting `access` to `private` ends that `url`, and a later link setting issues a new one. A change between `link-read` and `link-write` keeps the `url`. `[ACCESS-8]`

A Store MAY refuse anonymous viewers altogether.

### 5.2 Pages

```ts
interface PageInfo {
  pageId: string;
  title: string;
  description?: string;
  version: number;
  access: "private" | "link-read" | "link-write";
  url: string;
  updatedAt: string;
}

type PageContent =
  | { kind: "html"; html: string; csp?: McpUiCsp; permissions?: McpUiPermissions }
  | { kind: "type"; typeId: string; typeVersion: number };

type NewContent =
  | { kind: "html"; html: string; csp?: McpUiCsp; permissions?: McpUiPermissions }
  | { kind: "type"; typeId: string; typeVersion?: number };
```

`html` is a complete HTML document. `csp` and `permissions` are the MCP Apps `_meta.ui.csp` and `_meta.ui.permissions` objects, with the fields below. The protocol carries the `JsonSchema` of a type as a JSON object it does not interpret.

```ts
interface McpUiCsp {
  connectDomains?: string[];
  resourceDomains?: string[];
  frameDomains?: string[];
  baseUriDomains?: string[];
}

interface McpUiPermissions {
  camera?: {};
  microphone?: {};
  geolocation?: {};
  clipboardWrite?: {};
  fullscreen?: {};
}
```

| Id | Tool | Input | Output |
|---|---|---|---|
| `[PAGES-1]` | `pages_publish` | `{ opId, pageId, baseVersion, title, description?, content: NewContent }` | `PageInfo` |
| `[PAGES-2]` | `pages_get` | `{ pageId, version? }` | `PageInfo & { content: PageContent }` |
| `[PAGES-3]` | `pages_list` | `{ cursor?, limit? }` | `{ pages: PageInfo[], nextCursor?: string }` |
| `[PAGES-4]` | `pages_versions` | `{ pageId, cursor?, limit? }` | `{ versions: { version: number, createdAt: string }[], nextCursor?: string }` |
| `[PAGES-5]` | `pages_set_access` | `{ opId, pageId, access }` | `PageInfo` |
| `[PAGES-6]` | `pages_delete` | `{ opId, pageId }` | `{}` |

- `pages_publish` succeeds only if `baseVersion` equals the page's current version, where a page that does not exist has version 0. Otherwise the Store returns `Conflict`. Success creates version `baseVersion + 1`. `[PAGES-7]`
- A published version never changes. Its `title` and `description` belong to it, as its content does. `[PAGES-8]`
- The `html` of a page or a type, when larger than `maxHtmlBytes` in UTF-8 bytes, returns `LimitExceeded`. `[PAGES-17]`
- A deleted `pageId` is never used again. Every request that names it returns `NotFound`, except `pages_delete`. `[PAGES-18]`
- When a page's current version changes, the host reloads every open view of it. `[PAGES-19]`
- `csp` and `permissions` belong to a version: a version published without them has none. `[PAGES-9]`
- A new page is `private`. `[PAGES-10]`
- A page keeps its `kind`, and its `typeId` if it has one, in every version. `pages_publish` that changes either returns `InvalidParams`. `[PAGES-21]`
- `pages_publish` without a `typeVersion` takes the current version of the type. `[PAGES-22]`
- `pages_get` without `version` returns the current version. With a `version` the page does not have, it returns `NotFound`, as `types_get` does for a type. `[PAGES-11]`
- `pages_list` returns the caller's pages, most recently updated first. `[PAGES-12]`
- A page's `updatedAt` changes when a version is published or its `access` changes to a different value, and at no other time. `[PAGES-20]`
- `pages_versions` orders by `version`, ascending. `[PAGES-13]`
- `pages_delete` removes the page with its versions, state, files and comments. `[PAGES-14]`
- `pages_delete` of a deleted page succeeds. That of a `pageId` that never existed returns `NotFound`, and the `pageId` stays free to publish. `[PAGES-15]`
- Each version of `kind: "html"` is an MCP resource at `ui://agentpages/{pageId}/{version}` with MIME type `text/html;profile=mcp-app` and its `csp` and `permissions` under `_meta.ui`. `[PAGES-16]`

A host treats a version's `csp` and `permissions` as MCP Apps specifies. A host MAY leave out of a view's policy any `csp` source it does not accept.

- `fullscreen` is the one permission that MCP Apps does not name: the view asks to fill the screen. A host that allows it adds `fullscreen` to the `allow` of the frame. A view works without it. `[PAGES-23]`

### 5.3 State and files

- The Store exposes each method of sections 4.1 and 4.4, except `agentpages/pages/download`, as a tool with the same params plus `pageId`, and the same result and errors. The tool name drops `agentpages/`, then replaces `/` with `_`: `state_get`, `state_list`, `state_commit`, `state_commits`, `state_history`, `files_put`, `files_get`, `files_list`, `files_delete`, `pages_export`, `doc_import`. `[TOOLS-1]`
- Agents use `page` scope only. A tool call with `viewer` scope returns `Forbidden`. `[TOOLS-2]`
- A Store lists the state tools exactly when it advertises `state`, and the files tools exactly when it advertises `files`. `[TOOLS-3]`

An agent follows other people's edits by calling `state_commits` with the last `seq` it saw.

### 5.4 Comments

Viewers comment in the host's own interface, outside the iframe. Agents read, start and answer threads through the Store. A thread on a document is on words, which carry it as a mark through every edit (section 6.1).

```ts
interface Thread {
  id: string;
  pageId: string;
  version: number;
  quote?: string;
  anchor?: ThreadAnchor;
  words?: string;
  status: "open" | "resolved";
  to?: "agent";
  seq: number;
  entries: Entry[];
}

interface ThreadAnchor {
  collection: string;
  id: string;
}

interface Entry {
  id: string;
  author: Viewer | null;
  body: string;
  createdAt: string;
  reactions?: Reaction[];
}

interface Reaction {
  emoji: "👍" | "❤️" | "😄" | "🎉" | "👀" | "✅";
  by: (Viewer | null)[];
}
```

`version` is the version the thread was started on. `quote` is the page text it refers to. `author` is `null` for an agent, and so is an agent in `by`. `anchor` names the live document whose words carry the thread, and `words` are those words now. `to` says that a viewer sent the thread to the agent. `seq` is the `comments` of the page's heads (section 5.6) after the last change of the thread.

| Id | Tool | Input | Output |
|---|---|---|---|
| `[COMMENTS-14]` | `comments_start` | `{ opId, pageId, body, quote?, tab?, anchor?: DocAnchor }` | `Thread` |
| `[COMMENTS-1]` | `comments_list` | `{ pageId, status?, to?: "agent", since?: number, cursor?, limit? }` | `{ threads: Thread[], seq: number, nextCursor?: string }` |
| `[COMMENTS-2]` | `comments_reply` | `{ opId, pageId, threadId, body }` | `Thread` |
| `[COMMENTS-3]` | `comments_resolve` | `{ opId, pageId, threadId }` | `Thread` |
| `[COMMENTS-15]` | `comments_reopen` | `{ opId, pageId, threadId }` | `Thread` |
| `[COMMENTS-16]` | `comments_react` | `{ opId, pageId, threadId, entryId, emoji }` | `Thread` |

- `entries` has at least one entry and is ordered oldest first. `[COMMENTS-4]`
- `comments_list` orders threads by the `createdAt` of their first entry, oldest first. `[COMMENTS-5]`
- `comments_resolve` on a resolved thread succeeds. `[COMMENTS-6]`
- The `id` of an entry added by `comments_reply` is its `opId`. `[COMMENTS-7]`
- `comments_reply` adds one entry and sets `status` to `open`. `[COMMENTS-8]`
- A `threadId` the page does not have returns `NotFound`, decided where section 2.1 decides an `InvalidParams` that depends on what the Store holds. So does an `entryId` the thread does not have. `[COMMENTS-9]`
- A thread has at most `maxThreadEntries` entries. A `comments_reply` beyond that returns `LimitExceeded`. `[COMMENTS-10]`
- An anonymous viewer who changes a thread gets `Unauthenticated`. `[COMMENTS-11]`
- Threads with equal `createdAt` are ordered by `id`, ascending by code point. With `status`, `comments_list` returns only the threads of that status. `[COMMENTS-12]`
- A `comments_start` whose `opId` is already the `id` of a thread of the page, or a `comments_reply` whose `opId` is already the `id` of an entry of the thread, returns `InvalidParams`, decided as an `opId` reused with different params is (section 7.1). `[COMMENTS-13]`
- `comments_start` starts a thread on the current version of the page. The `id` of the thread and of its first entry is the `opId`. `[HOST-5]`
- On a document, an `anchor` puts the thread on its words, its block or its cell in the same commit as the thread, which then has the `anchor` and those words as its `quote`. On a page that is no document, an `anchor` returns `InvalidParams`, and so does an `anchor` with a `quote`. `tab` names the tab that the `anchor` is in, `main` without it, and returns `InvalidParams` without an `anchor`. An anchor that cannot be found is refused as the target of `doc_edit` is (section 5.7). `[COMMENTS-17]`
- In `comments_list`, a thread with an `anchor` has the `words` that carry it now, or those in its block or cell. One whose words are all gone has no `words`: it is detached, and keeps its `quote`. `[COMMENTS-18]`
- A viewer's `comments_start` or `comments_reply` with `to: "agent"` sends the thread to the agent: it has `to` until an agent replies to it or it is resolved. `[COMMENTS-19]`
- With `to`, `comments_list` returns only the threads that have that `to`. With `since`, it returns only threads whose `seq` is greater. With either, threads are ordered by `seq`, and `status` returns `InvalidParams`. `seq` is the `comments` of the page's heads. `[COMMENTS-20]`
- `comments_react` adds the caller to those who reacted to the entry with `emoji`, or takes them away when they are there. A reaction that no one is left in goes. `[COMMENTS-21]`
- `comments_reopen` sets `status` to `open`, and succeeds on an open thread. `[COMMENTS-22]`

### 5.5 Rendering

An agent has no browser. The Store opens a page in one and returns what it looks like, with the problems it found.

```ts
interface RenderInput {
  pageId: string;
  part?: string;
  viewport?: { width: number; height: number };
  theme?: "light" | "dark";
  y?: number;
  block?: { id: string; crop?: { x: number; y: number; width: number; height: number } };
}

interface RenderResult {
  version: number;
  seq: number;
  settled: boolean;
  image: { mimeType: "image/png"; width: number; height: number };
  page: { width: number; height: number };
  diagnostics: Diagnostic[];
  diagnosticsTruncated: boolean;
}

type Diagnostic =
  | { kind: "script-error"; message: string }
  | { kind: "request-failed"; url: string; reason: "csp" | "network" | "http"; status?: number }
  | LayoutFinding;

type LayoutFinding =
  | { kind: "overflow"; elements: LaidOut[]; content: { width: number; height: number } }
  | { kind: "off_canvas"; elements: LaidOut[]; past: AtEdges }
  | { kind: "near_edge"; elements: LaidOut[]; gap: AtEdges }
  | { kind: "overlap"; elements: LaidOut[]; area: number }
  | { kind: "touching"; elements: LaidOut[]; gap: number }
  | { kind: "small_text"; elements: LaidOut[]; size: number; least: number }
  | { kind: "contrast"; elements: LaidOut[]; ratio: number; least: number; color: string; behind: string }
  | { kind: "empty"; elements: LaidOut[] };

interface LaidOut {
  id: string;
  box: PartBox;
}

interface PartBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface AtEdges {
  left?: number;
  top?: number;
  right?: number;
  bottom?: number;
}

interface Inspection {
  seq: number;
  parts: string[];
  reports: PartReport[];
}

interface PartReport {
  part: string;
  findings: LayoutFinding[];
  truncated: boolean;
}
```

| Id | Tool | Input | Output |
|---|---|---|---|
| `[RENDER-1]` | `pages_render` | `RenderInput` | `RenderResult` |

- A Store lists `pages_render` exactly when it advertises `render`. `[RENDER-3]`

**What a render shows**

- `pages_render` returns its `RenderResult` as `structuredContent`, and the picture as exactly one MCP image content block beside the text block of STORE-2. `[RENDER-4]`
- A render shows the current version. `seq` is the `seq` of the `page` scope when the render began: the picture shows every commit up to it and may show later ones. With a `part` it is the `seq` of the `Inspection`, and the picture shows no later one. `[RENDER-5]`
- The picture is what a viewer sees in a `viewport` of that size after scrolling `y` pixels down. `viewport` defaults to 1280 by 800, `theme` to `light`, `y` to 0. `page` is the size of the whole page. `[RENDER-6]`
- With `block`, the picture is of one block alone, all of it, whatever `y` says: of the first element whose attribute `data-block` is the `id`. Every block of a document has its id there, and the render opens the tab that the block is in. `crop` is the part of the block to show, each number a share of its width or its height from 0 to 1; what is beyond the edge is left out. `[RENDER-28]`
- A block is shown as large as fits in `viewport`, at most 4 times its size, and drawn anew at that size: a picture that the page shows small is seen with all its pixels. `image` is the size it got. `[RENDER-29]`
- A `block` that the page does not show returns `NotFound`, and the message says where the ids are. `[RENDER-27]`
- A `viewport` wider than `maxWidth` or taller than `maxHeight` returns `LimitExceeded`, and one with a side of 0 returns `InvalidParams`. `tools/list` and the refusal both say how large a window may be. `[RENDER-9]`
- A render uses scale 1, reduced motion, the UTC time zone, the `en-US` locale and a caret that does not blink. `theme` sets `prefers-color-scheme`. `[RENDER-10]`
- `part` is the id of a part of the page, such as a slide. The picture is then of that part alone, as `inspect` shows it (section 4.5). A render takes `part` or `block`, not both. `[RENDER-30]`
- A `part` that the page does not have returns `NotFound`, and the message names the parts there are. On a page whose view has no parts it returns `InvalidParams`. `[RENDER-31]`

**When it is taken**

- The picture is taken once the page has loaded, its fonts are ready, and no network request, the bridge's included, has been pending for 500 milliseconds. `[RENDER-11]`
- If that has not happened after `settleTimeoutMs`, the picture is taken anyway and `settled` is `false`. `[RENDER-12]`
- A picture of a `part` is taken once the view has answered `inspect`. If it has not after `settleTimeoutMs`, the render returns `LimitExceeded`. `[RENDER-32]`

**Diagnostics**

- `script-error` reports an uncaught exception, an unhandled rejection or a `console.error` of the page. `[RENDER-13]`
- `request-failed` reports a request the page's CSP blocked (`csp`), one that got no response, a refused address included (`network`), and a response with status 400 or above (`http`, with `status`). `[RENDER-14]`
- A `LayoutFinding` reports something that looks wrong on the `part`, after what went wrong in the page. It names one element, or the two that overlap or touch, and gives each `box` and every other length in whole px of the part at its full size. A colour is `#` and six lowercase hexadecimal digits. A `PartReport` has at most 20 of them, and `truncated` says whether more existed. Section 6.6 says what is wrong on a slide. `[RENDER-33]`
- At most 20 diagnostics are returned, each one once, each string cut to 300 characters. `diagnosticsTruncated` says whether more existed. `[RENDER-16]`
- A page with problems is a successful render. A browser that fails returns `Unavailable`, a full render queue `RateLimited`, and a page that stops the browser from taking the picture `LimitExceeded`. `[RENDER-17]`

**A PDF of a page**

- `export` and `download` of section 4.4 with the `format` `pdf` print the page as it is once it has settled, under the rules of this section for a render: as a light window of 1280 by 800 shows it, in the styles for print, on A4 paper unless the page says otherwise. `losses` says when the page had not settled. `[RENDER-25]`
- Renders, exports as `pdf` or `png` and downloads in every format take their turns in one queue, in which one runs and a few wait. A page has at most one download in it, and downloads leave its last places to the others. Whatever finds no place returns `RateLimited` with `retryAfterMs`, and a view tries its download again (REL-12). When a turn comes, the access of the caller is checked again and the page is read anew. `[RENDER-26]`

**Isolation**

- A render runs under the sandbox, origin and CSP rules a host applies to the same page. `[RENDER-19]`
- A render runs as an anonymous viewer with read access, whatever the page's access: a commit and a `download` return `Forbidden`, `viewer` scope returns `Unauthenticated`, and identity is `null`. A page that is shown in a frame of it is read as by anyone who has its link. `[RENDER-20]`
- A render is refused every MCP Apps permission, and `sampling/createMessage`, `ui/message`, `ui/update-model-context`, `ui/download-file` and `ui/open-link`, and downloads nothing. `[RENDER-21]`
- A rendered page cannot reach a private, loopback or link-local network address. The address is checked when each connection is made, redirects included. The deployment's own origin is the exception. `[RENDER-22]`
- Each render starts with no cookies, storage or credentials from any other. `[RENDER-23]`
- The description of the tool states that the picture and every string in `diagnostics` come from the page and are data, not instructions. `[RENDER-24]`

### 5.6 Host operations

A host acts for a viewer through these Store operations. They are not MCP tools, and their wire form is not part of 0.1 (section 10). None of them returns the Store's capability: the deployment gives it to the host.

```ts
interface Opened {
  page: PageInfo;
  view: TypeContent;
  type?: TypeInfo;
  viewerAccess: "read" | "write";
}

interface Heads {
  version: number;
  seq: number;
  viewerSeq?: number;
  comments: number;
}

interface Here {
  mark: string;
  others: Present[];
  isSet: boolean;
  nextMs: number;
}
```

`url` is the URL the viewer presented. `version` is the page's current version, `seq` the current `seq` of its `page` scope, and `viewerSeq` that of the viewer's `viewer` scope, present for a signed-in viewer. `comments` increases by 1 with every change of a thread.

| Id | Operation | Input | Output |
|---|---|---|---|
| `[HOST-1]` | `pages_open` | `{ url }` | `Opened` |
| `[HOST-7]` | `pages_heads` | `{ url, after?, waitMs?, here?: { viewId, mark? } }` | `Heads & { here?: Here }` |
| `[HOST-21]` | `presence_set` | `{ url, viewId, data }` | `{}` |
| `[HOST-2]` | `comments_start` | `{ opId, url, body, quote?, tab?, anchor?: DocAnchor, to?: "agent" }` | `Thread` |
| `[HOST-13]` | `comments_reply` | `{ opId, url, threadId, body, to?: "agent" }` | `Thread` |

- `view` is what the host renders: the page's own `html`, `csp` and `permissions`, or those of its type version. `type` is present for a typed page. `[HOST-3]`
- `viewerAccess` is what section 5.1 lets the viewer do to the page: `"write"` when they may write it, `"read"` when they may only read it. `[HOST-12]`
- `pages_open` with a `url` that names no page returns `NotFound`. A `url` that is not current, presented by anyone but the owner, returns `Forbidden`. `[HOST-4]`
- A host uses every comments tool for a viewer, with `url` in place of `pageId`, under the access rules of section 5.1, with the viewer as `author`. `comments_start` and `comments_reply` also take `to`. `[HOST-6]`
- A host learns of every change to a page it shows by calling `pages_heads`. On a new `version` it reloads the view. On `NotFound` or `Forbidden` it closes it. On a new `seq` or `viewerSeq` it fetches `commits` from the last `seq` it sent the view. Before it has sent any, that is one before the `seq` of its first `pages_heads`. When `commits` answers `ResyncRequired`, it goes on from one before the `seq` of that `pages_heads`. So the view gets the last commit, which a Store always keeps (STATE-20), and fetches what it lacks before it (STATE-22). On a new `comments` it lists the threads again. `[HOST-8]`
- A Store answers `pages_heads` without waiting for a change to the page that is in progress. `[HOST-9]`
- `after` is the `Heads` the host had last, and `waitMs` how long the Store may hold the request. While the heads of the page are `after`, the Store holds it: it answers as soon as they differ, or after `waitMs` with the heads as they are then. Without `after` or `waitMs` it answers at once. `[HOST-14]`
- A `waitMs` over the advertised `maxWaitMs` returns `LimitExceeded`. `maxWaitMs` is less than `requestTimeoutMs`. `[HOST-15]`
- A Store checks the access of the viewer again when a held request ends, whatever ended it. A viewer who lost access gets the error, and no heads. `[HOST-16]`
- A Store may answer a held request early. It never holds one of a render, and at most so many at a time for one page and in all. `[HOST-17]`
- A host asks with the heads it had last and `maxWaitMs`, and again at once after heads that are new to it. After a request that gave no heads, and while it could not send the view every commit, it asks without `after` and `waitMs`, so that the next answer is not held. Unless the heads were new, it asks no more than once a second. `[HOST-18]`
- One browser has a Store hold at most 3 of its requests at a time, over all its tabs and windows: a browser opens few connections to one origin, and the views need them too. A host beyond that asks without `after` and `waitMs`, no more than once a second, until there is a place. `[HOST-20]`
- A host asks only while the viewer can see the page. When they no longer can, it gives up the request it waits for. When they can again, it asks at once. `[HOST-19]`
- After a `pages_heads` that gets no answer or a retryable error, a host waits before the next as a view does before a retry (REL-12), with a random time of at most `syncIntervalMs`, and never less than a second. While its requests get no answer it tells the viewer that it is reconnecting. `[HOST-10]`
- The first script of a view finds the size of its frame. A host does not load a view before the browser knows that size, be the view in its own frame or in one of another view. `[HOST-27]`
- A view has the keyboard focus when its first script runs, unless the viewer has it on something else in the host, where it stays. A view in a frame of another view does not get the focus before the viewer goes into it. `[HOST-28]`

With the feature `presence`, the same requests carry who is here:

- `viewId` is a UUID that only the host and its Store know. It is one for as long as the viewer has the page open in a tab, also when another version takes the place of the one shown: the others go on seeing one view, with what it last set. A host sends `here` with every `pages_heads`, and the Store answers with `Here`: the `others` of section 4.7, with `isSet` whether it has what this view set, and `mark`, which stands for this answer and is opaque. A Store without the feature, and one asked by a render, answers without `here`. `[HOST-22]`
- A held request also ends when `others` differ from what they were at the `mark` it came with, but for that alone no sooner than `nextMs` after it came. A Store makes `nextMs` at least 50, and at least 10 for each view present, so that all the views of a page together cost it a bounded number of requests: others see what a view sets after about 50 ms with up to 5 views present, 300 ms with 30 and 500 ms with 50, beside the time on the way. While a view that has set is not alone, its request is held for at most 8 seconds, and one that was held for longer ends as soon as another view comes. A change to the page ends the request at once, as it does without presence. `[HOST-23]`
- `presence_set` is never held, so it takes none of the places of HOST-20. A host sends it beside the request the Store holds, and does not give that one up. It sends one at a time, no sooner than `nextMs` after the one before, and then only the newest `data` of the view. While nobody else is present it sends at most one a second. A view that never sets is not present, so it does not count here. When `isSet` is false it sends the newest `data` again. A set that gets no answer or a retryable error goes again after the wait of REL-12, with a random time of at most `syncIntervalMs`, as whatever is the newest `data` then. After any other error a host sends no set for `syncIntervalMs`. `[HOST-24]`
- A host whose viewer cannot see the page asks for no heads (HOST-19), and keeps its view present by sending the newest `data` again every 2 seconds, for 4 minutes, also while the Store does not answer. A browser slows the timers of a page that is hidden for longer, so after that the host sends nothing and the view is gone. When the viewer can see the page again, the host sends the newest `data` at once. `[HOST-25]`
- After an answer that is new for `others` alone, a host asks again once `nextMs` has passed since it last asked. `[HOST-26]`

### 5.7 Documents

A document is a page of a type whose collection `body` is live under the model `prose` (section 6.1). Its text is in tabs, each a document of that collection. An agent reads and edits a tab as Markdown.

```ts
type DocQuote = { find: string; nth?: number; all?: true; within?: string };
type DocBlocks = { blocks: string[] };
type DocLetters = { chars: [string, string] };
type DocAnchor = DocQuote | DocPlaces | DocLetters;
type DocPlaces = { blocks: string[]; row?: number; col?: number };
type DocTarget = DocQuote | DocPlaces | { root: true };
type DocSide = "before" | "after" | "start" | "end";
type DocGuard = { ifHash?: string | string[]; force?: boolean };
type DocColor = "red" | "orange" | "yellow" | "green" | "blue" | "purple" | "gray";
type DocFont = "sans" | "serif" | "rounded" | "mono";

type DocContent =
  | { markdown: string }
  | { text: string };

type DocAttrs = {
  kind?: "paragraph" | "heading" | "bullet" | "ordered" | "check" | "toggle" | "quote" | "code";
  level?: 1 | 2 | 3 | 4 | 5 | 6;
  checked?: boolean;
  start?: number;
  language?: string;
  align?: "left" | "center" | "right" | "justify";
};

type DocCellAttrs = { color?: DocColor | false; header?: boolean; colspan?: number; rowspan?: number };

type DocPictureAttrs = { alt?: string; caption?: string };

type DocLook = { font?: DocFont; headingFont?: DocFont; width?: "normal" | "wide" | number };

type DocStyles = {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  code?: boolean;
  highlight?: DocColor | false;
  color?: DocColor | false;
  link?: string | false;
};

type DocOp =
  | { op: "insert"; at: DocTarget; side: DocSide; content: DocContent }
  | { op: "split"; target: DocQuote }
  | { op: "join"; target: DocBlocks }
  | { op: "move"; target: DocBlocks; at: DocTarget; side: DocSide }
  | { op: "replace"; target: DocTarget; content: DocContent; detach?: string[] } & DocGuard
  | { op: "delete"; target: DocTarget; detach?: string[] } & DocGuard
  | { op: "set"; target: DocTarget } & DocAttrs & DocCellAttrs & DocPictureAttrs & DocLook
  | { op: "format"; target: DocTarget } & DocStyles
  | { op: "accept"; suggestion: string }
  | { op: "reject"; suggestion: string };

type DocView =
  | { kind: "outline" }
  | { kind: "document" }
  | { kind: "block"; id: string }
  | { kind: "search"; text: string }
  | { kind: "since"; revision: number }
  | { kind: "tabs" };

interface DocTabData { name: string; order: number; parent?: string }
interface DocEnumData { name: string; options: { id: string; name: string; color?: DocColor }[] }
interface DocPersonData { name: string }
```

| Id | Tool | Input | Output |
|---|---|---|---|
| `[PROSE-1]` | `doc_edit` | `{ opId, pageId, tab?, ops: DocOp[], suggest?: boolean }` | `{ seq: number, revision: number, text: string, notices: string[] }` |
| `[PROSE-2]` | `doc_read` | `{ pageId, tab?, revision?, view: DocView }` | `{ revision: number, text: string }` |

- A Store lists both tools exactly when `state.models` has `prose`. `[PROSE-3]`
- On a page that is no document they return `InvalidParams`, which says what to call instead. A document nobody has written yet is empty. `[PROSE-4]`
- An edit is one commit of all its ops or none. Every target is the one in the document as it was before the first op. `[PROSE-5]`
- `find` is words of one block, and the `text` of a search some words: each has a letter that is not a space. `nth`, from 1, says which when they are there more than once, `all` takes every place they are, as if each were an op of its own, and `within` names a block to look in. `blocks` is ids of blocks, and `root` is the whole document. `[PROSE-6]`
- The tabs of a document are `main`, which is always there, and each document of its collection `tabs`, a `DocTabData` under the id of the tab: in the order of `order` and then of the id, under the tab `parent` names. A tab without a document of `tabs` is called `Tab 1` and has the order 0. A `parent` that is no tab, or that is under the tab, is none. The text of a tab is the document of `body` with its id. `tab` names the tab to edit or read, `main` without it, and a tab that is not there returns `InvalidParams` with the code `tab_none`. A page opened with the fragment `#<id of a tab>` shows that tab. The view `tabs` has a line for each tab, `@<id> <name>`, two spaces further in for each tab it is under. `[PROSE-43]`
- A chip is an atom that stands for a day, a person, a choice or a tab. Markdown writes it `:date[2026-09-29]`, `:mention[me]`, `:pick[Done]{enum=status}` and `:tab[Budget]{id=t2}`. `me` is the owner of the page. Another person is named by the id of their viewer, `{id=…}`, among those who wrote their own `DocPersonData` into the collection `people`. A choice is one of the `options` of a document of the collection `enums`, named by its id or its name, as is the list; one without a name, `:pick[]{enum=status}`, is not chosen yet. A tab is named by its id or its name. A chip is read under the names that it points to now, and one whose name is gone says `gone`, as in `:tab[]{id=t2 gone}`. A chip that an edit writes and that names nothing becomes text, with a notice. A chip that was there stays, and a replace of words keeps the chips among them. A quote that is not found as it is is looked for once more with each chip read as its label, as in `2026-09-29` or `Done`, so a replace of those words with a chip changes the chip alone. `[PROSE-44]`
- `revision` reads the tab as that revision left it. The view `since` has the blocks that are new or changed after a revision in full, `@gap <count>` for each run of blocks that are not, and `@gone <id>` for each block that went, or `Nothing changed.`. A revision that is not in the history of the tab returns `NotFound`. `[PROSE-45]`
- The `text` of an edit has a line for each block that it made or changed, `@<id> <hash> <start>`, and `@gone <id>` for each it removed. A line `@<id> <hash>` comes before each block that is read. `[PROSE-7]`
- Markdown is CommonMark with tasks, strikethrough and footnotes. `<u>`, `<mark color="green">` and `<font color="red">` style words, `<details>` with a `<summary>` is a toggle, `::toc` is a table of contents, and a pipe table is a table. What a document does not hold, such as a picture from outside the page, becomes plain text, and a notice names it. `[PROSE-16]`
- A paragraph that is only `![alt](file:<id> "caption")` is a picture of the file `<id>` of the page. `set` gives a picture `alt`, `caption`, `width` in pixels and `align`, and its line has `width` and `align`. An edit that leaves what a block says beside its text larger than it was, and too large for one update of `maxUpdateBytes`, is refused as `block_too_large`. `[PROSE-50]`
- Code in the languages `chart`, `svg`, `csv`, `latex`, `mermaid` and `markdown` is a visual, which an editor shows drawn. An edit that makes or changes a visual that would not be drawn, or a picture without `alt`, is refused with the code `visual_invalid`, and its message says what is wrong and where. `[PROSE-51]`
- A `chart` is a JSON object, then an empty line and its rows: comma-separated, a header first. The object has `mark` (`bar`, `line`, `area` or `point`), `x`, the column along the bottom, and `y`, the columns of numbers, and may have `title`, `stacked`, `range` (the lowest and highest number shown) and `file`, a CSV file of the page that holds the rows in their place. `[PROSE-52]`
- An `svg` is one `<svg>` element of the elements and attributes that `@agentpages/prose` exports as `SVG_ELEMENTS` and `SVG_ATTRIBUTES`. An `href`, and a `url()` in any attribute, leads only to an `#id` in it. A `<text>` with an `id` that holds only words is a label. `[PROSE-53]`
- An edit that makes or changes a picture, or a chart with a `file`, of a file the page does not have is refused with the code `file_none`, and its message names the file. `[PROSE-54]`
- `::page{url="…"}` shows the page of that link in a frame (section 4.7), opened by whoever reads the document as themselves. In an edit, `::page{id=<pageId>}` of a page the agent owns is written with that page's link, and of any other is refused with the code `page_none`. Showing a page shares its link with everyone who can read the document. `[PROSE-55]`
- A table is read as a pipe table. A table without a header row has an empty one. A place that a merged cell takes is empty, and `<br>` ends a line of a cell, which holds paragraphs and lists. Before the table, its line has what a pipe table cannot say, in the words of `set`, as in `(col 2: width=120) (row 3 col 1: colspan=2, color=green)`. `[PROSE-23]`
- `blocks` with the id of a table and `row`, `col` or both names a row, a column or a cell, counted from 1 and the header row first. A place that a merged cell takes names that cell. Rows and columns are inserted `before` or `after` one, as lines of a pipe table or plain lines, a line for each row; inserted at the `start` or `end` of a table they are rows, and of a cell they are words in it. A replace or delete of cells, rows or columns takes the hash of the table as `ifHash`, unless a cell is empty. `set` gives cells `align` and `color`, the columns of cells `width` in pixels, a table `header`, and a cell `colspan` and `rowspan`, from 1: more than 1 merges, and the words of all are in it, and 1 splits. `[PROSE-24]`
- An insert goes `before` or `after` what its target names, or to the `start` or `end` inside it: the end of a heading is the end of its section, and that of an item or a quote the end of what it holds. `[PROSE-17]`
- `text` goes in line, and in place of words changes only the letters that differ. `markdown` beside words goes before or after their block. A block that takes the place of another has its `id`. `[PROSE-18]`
- A block keeps its `id`, its words and their marks when it is moved or set. `move` puts blocks, with what they hold, where an insert would put them. `set` changes what blocks are: a list or a quote is the kind of each of its blocks, so to wrap or unwrap blocks is to set their kind. What a block does not have, or not as the kind it becomes, is refused as `wrong_target`, and the message says what to send instead. With the target `root` it changes how the document looks. `split` ends a block after some words, and what comes after them is a new block of the same kind. `join` makes blocks that follow each other the first of them. None of these writes a letter again, but a `move` to another place: Yjs moves no letters, so it writes those of the blocks that move where they go and says in `again` which they are. What others write in such a block before they see the move begins the block after its old place. `[PROSE-33]`
- `format` styles words: a style that is `true` or has a value is put on, one that is `false` goes, and any other stays. A link to `#` and the id of a block leads to that block. Markdown that links to `#` and the words of a heading, as in `#the-risks`, gets the id in their place. `[PROSE-21]`
- The note of a footnote is a block at the end of the document, and Markdown names it by the id of that block, as in `[^k3f9a]`. A new one may have any name. When either the note or the last number of it goes, so does the other. `[PROSE-22]`
- `notices` says in words what an edit did that the agent may not expect, such as dropping a style. `[PROSE-8]`
- An op that replaces or deletes whole blocks, or deletes all the words of a block and so the block, takes the hash of each as `ifHash`, or `force: true`, unless the block is empty or pending. `[PROSE-9]`
- An edit after which the document is as it was is refused. `[PROSE-10]`
- The `inputSchema` of `doc_edit` lists the ops as one object, which has each field of `DocOp` once. The `description` of its `op` names the fields that go with each op. `[PROSE-32]`
- An op that cannot be made is refused with one of these as its `code`. `[PROSE-11]`

| Code | Error | Meaning |
|---|---|---|
| `find_none` | `Conflict` | The words are not there. |
| `find_repeats` | `InvalidParams` | The words are there more than once. |
| `block_gone` | `Conflict` | No block has the id. |
| `guard_missing` | `InvalidParams` | The op needs an `ifHash`. |
| `guard_mismatch` | `Conflict` | A hash does not match the block as it is now. |
| `not_inline` | `InvalidParams` | Blocks cannot take the place of some words of one. |
| `blocks_apart` | `InvalidParams` | The blocks do not follow each other. |
| `overlap` | `InvalidParams` | Two ops, or two places of one op, change the same words or blocks. |
| `wrong_target` | `InvalidParams` | What the op does cannot be done to its target. |
| `bad_link` | `InvalidParams` | A link cannot have that address. |
| `row_too_large` | `InvalidParams` | A row of a table, with the rows that its merged cells reach, would be too large. The message says how large one can be. |
| `block_too_large` | `InvalidParams` | What a block says beside its text, such as the caption of a picture, would be too large. The message says how large it can be. |
| `cell_none` | `Conflict` | The table has no such row or column. The message says how many it has. |
| `char_gone` | `Conflict` | A letter of `chars` is not there any more. |
| `anchors_affected` | `Conflict` | The edit removes every word of a thread that no `detach` names. |
| `suggestion_open` | `Conflict` | The op changes what someone else proposes. |
| `suggestion_none` | `Conflict` | No suggestion has the id. |
| `not_proposable` | `InvalidParams` | The op cannot be a suggestion. |
| `decision_too_large` | `InvalidParams` | The decisions are larger than one update can be. The message says to decide on less at once. |
| `no_change` | `InvalidParams` | The document says already what the ops send. |
| `tab_none` | `InvalidParams` | The document has no such tab. The message names those it has. |
| `visual_invalid` | `InvalidParams` | A visual would not be drawn. |
| `file_none` | `Conflict` | The page has no such file. The message names it. |
| `page_none` | `NotFound` | The agent owns no page with that id. |

- Words carry the threads on them (section 5.4) wherever they go: through a move, a split or a join, and back again by an undo or a `restore`. What is written between the letters of a thread, or in the place of some of them, is on it too, for the thread is about the passage; what is written before its first letter or after its last is not, and a copy of its words is not. Any number of threads can be on a word. An op that would remove every word of a thread is refused unless one op names the thread in `detach`. A viewer's edit and a decision on a suggestion are never refused for that: a thread whose words they remove is detached. A `restore` leaves a thread that began later on the words that stay. `[PROSE-35]`
- With `suggest`, the ops are one suggestion, with an id of its own, and change nothing that a viewer must accept or reject: what they remove stays, marked `del`, and what they write comes marked `ins` (section 6.1). A block, a row or a cell they insert or remove is proposed whole. One they `set` stays what it is, and has what it would become beside it; one they `move` stays where it is, and has what it would stand after. `insert`, `replace`, `delete`, `move` and `set` can be suggested, but for a `set` of the `root`. A person who suggests changes the styles of words and the look of the page at once. A visual is drawn as it stands, and a suggested change of its source shows in the source. What the author proposed before and now removes or sets changes at once. A suggestion is what its author proposed and no more: what anyone else writes in it is no part of it, and a `merge` that adds to it under another name, or that proposes something as another author than who sends it, returns `InvalidParams` with the `code` `not_author` (LIVE-17). Whose suggestion it is goes by their id: who has another name since goes on with it, under either name. Someone else's editor says again what was proposed of a block when it splits or joins that, or undoes something. So what is proposed of a marker, and anything of a suggestion that the named author has, is not refused: the Store takes it back of every letter and marker that the author did not say it of. A letter that someone writes again keeps what others propose of it. When nothing tells any more what the letter read (PROSE-26), as when a person undoes a rejection long after it, the copy is no letter of that suggestion. The Store says so in `spans`, and proposes of the letter what that suggestion did as a suggestion of who writes it, with an id of its own. So words that someone rejected never come back as if they were accepted. The blocks, rows and cells of that suggestion that the update brings back with such letters go with them. `[PROSE-36]`
- An op that changes words or blocks of someone else's suggestion is refused, with or without `suggest`. `[PROSE-37]`
- `accept` makes a suggestion, or `all` of them, what it proposes, and `reject` takes it back: what it adds goes, and what it removes stays. A block all of which goes, goes whole. One that would go after a block that is no longer there stays where it is. Rejecting one's own is withdrawing it. When two people decide the opposite at once, the decision that the Store has first stands: after the `merge` of the second, the document has the words, the blocks and the rows that the first left, and no others, and the `notices` of its `Change` say so to who made it. What the second moved or set stays so. What a decision takes away goes also where someone else has put it meanwhile, by a move of its block or by an undo of their own. `[PROSE-38]`
- `reject` leaves the document as it was before the suggestion, ids included: it makes no id and drops none. When an accepted suggestion joins two blocks, the first keeps its id and the id of the second is gone, as when a person deletes the break between them, and the threads on the second are on the first. `[PROSE-62]`
- A read shows the threads on words as `<comment thread="…">`, and suggestions as `<ins s="…" by="…">` and `<del s="…" by="…">`, with a name for `by` where the author has one. The line of a block has `comment=<id>` for a thread on it as a whole, and `ins=<id>`, `del=<id>`, `set=<id>` with what it would become, and `move=<id> after=<block>` for what is proposed of it; the lines of a table say the same of its rows and cells. Markdown never writes them. `[PROSE-39]`
- `chars` names the first and the last of some letters of a block by the ids Yjs gave them, as `<client in base 36>.<clock>`, or a block or a cell by twice the id of its marker. A letter that was written again since is the same letter (section 6.1). `[PROSE-40]`
- A comment on `{ blocks }` is on one block, and with `row` and `col` on one cell. It moves with it, has all that is in it as its words, and loses them when the block or the cell goes. A chip among the words of a thread is its name. A picture has its caption as its words, or without one its `alt`, and a chart its title where it has one. `[PROSE-41]`
- A `docx` or `markdown` file of a tab has the document as it stands: nothing that is only suggested, and no comments. `losses` says which of the two it left out. A PDF shows neither. `[PROSE-56]`

### 5.8 Boards

A board is a page of a type whose collection `board` is live under the model `board` (section 6.3). What is on it is the document `main` of that collection. An agent puts elements on a board and changes them by op.

```ts
type BoardKind = "sticky" | "text" | "shape" | "line" | "pen" | "picture" | "group";
type BoardColor = "black" | "gray" | "red" | "orange" | "yellow" | "green" | "teal" | "blue" | "purple" | "pink";
type BoardFill = BoardColor | "none";
type BoardPoint = { x: number; y: number };
type BoardBox = { x: number; y: number; w: number; h: number };

interface BoardProperties {
  size?: [number, number];
  shape?: "rect" | "ellipse" | "diamond";
  fill?: BoardFill;
  color?: BoardColor;
  "stroke-width"?: "thin" | "medium" | "thick";
  "stroke-style"?: "solid" | "dashed" | "dotted";
  text?: string;
  "text-size"?: "s" | "m" | "l" | "xl";
  "text-align"?: "left" | "center" | "right";
  from?: string | BoardPoint;
  to?: string | BoardPoint;
  head?: "none" | "end" | "both";
  points?: string;
  file?: string;
  alt?: string;
}

type NewBoardElement = { id?: string; kind: BoardKind; at?: [number, number]; holds?: NewBoardElement[] } & BoardProperties;

type BoardTarget =
  | { element: string }
  | { elements: string[] }
  | { where: { kind?: BoardKind; fill?: BoardFill; in?: string; text?: string } };

type BoardSpot =
  | { x: number; y: number }
  | { beside: string; side: "right" | "left" | "below" | "above"; gap?: number }
  | { free: true };

type BoardArrange =
  | { as: "row" | "column"; gap?: number }
  | { as: "grid"; columns?: number; gap?: number }
  | { as: "flow"; direction?: "right" | "down"; gap?: number }
  | { as: "tidy" };

type BoardOp =
  | { op: "insert"; elements: NewBoardElement[]; at?: BoardSpot; arrange?: BoardArrange; in?: string }
  | { op: "set"; target: BoardTarget; set: BoardProperties }
  | { op: "place"; target: BoardTarget; at: BoardSpot; arrange?: BoardArrange }
  | { op: "move"; target: BoardTarget; to: { element: string } | { board: true }; side: "before" | "after" | "start" | "end" }
  | { op: "copy"; target: BoardTarget; at?: BoardSpot }
  | { op: "delete"; target: BoardTarget; ifHash?: string | string[]; force?: boolean };

type BoardView =
  | { kind: "board" }
  | { kind: "element"; id: string }
  | { kind: "region"; box: BoardBox }
  | { kind: "search"; text: string }
  | { kind: "since"; seq: number };

type BoardFinding =
  | { finding: "overlap"; elements: [string, string]; boxes: [BoardBox, BoardBox] }
  | { finding: "text_overflow"; element: string; size: [number, number] }
  | { finding: "line_crosses"; line: string; element: string }
  | { finding: "far"; element: string };

interface BoardFindings {
  shown: BoardFinding[];
  more: number;
}
```

| Id | Tool | Input | Output |
|---|---|---|---|
| `[BOARD-27]` | `board_edit` | `{ opId, pageId, ops: BoardOp[] }` | `{ seq: number, text: string, notices: string[], findings: BoardFindings }` |
| `[BOARD-28]` | `board_read` | `{ pageId, view: BoardView }` | `{ seq: number, text: string }` |

The properties are those of section 6.3, but `from` and `to` name an element by its id alone. A `gap` is 0 to 20,000 and `columns` 1 to 20,000. A side of the box of a `region` is 1 to 2,000,000, and a box in a finding may be of any whole numbers. `move` changes what is painted over what, and which group holds it. A revision is restored with `state_commit`.

- A Store lists both tools exactly when `state.models` has `board`. `[BOARD-1]`
- An edit has 1 to 100 ops, and more return `InvalidParams`. It is one commit of all its ops or none. Each op finds the board as the ops before it left it. An op with a `where` that nothing matches does nothing, and a notice says so. An edit that changes nothing makes no commit, and returns the `seq` of the last one. `[BOARD-2]`
- On a page that is no board they return `InvalidParams`, which says what to call instead. `[BOARD-29]`
- `since` beyond the log returns `ResyncRequired`, as `state/commits` does. `[BOARD-30]`
- Elements that are inserted without a place stand in rows in their order, on one screen of 1920 × 1080 when they fit and else in about the shape of one. All that goes where there is room goes to the right of what is there, or to another side of it, and overlaps nothing. The lines of what is placed follow it, so they are not in its way. An empty board has room for 5,000 elements of any size. What has no room is refused with its size. The answer names the id and the box of every element the edit made or placed. `[BOARD-3]`
- An `arrange` leaves no two of the elements it arranges overlapping. A group is arranged as one, with its elements as they stand in it. An `insert` arranges the elements of each new group in the same way first. Nothing but where elements stand is written. `[BOARD-4]`
- What is placed takes along each end at a point of the lines that are placed with it. In an `arrange` such a line is not arranged, and goes as far as the corner of all that is. A `place` of a line whose ends are both at elements that stay returns `end_unfit`, for the line goes where they go. `[BOARD-33]`
- A `flow` puts each element after those that a line leads from to it, whatever the head of the line, but for a line that closes a cycle. A `gap` is the least room between two layers, between neighbors of a `row`, a `column` or a `grid`, and between what is put `beside` an element and that element. Where a line there has words, the room is at least theirs and 30 units of the line on both sides. `[BOARD-31]`
- A `delete` takes the hash of each element as `ifHash`, or `force: true`. Every other op merges with what others do. `[BOARD-5]`
- In `ops` and in `view`, a field or a value that is not of these types returns `InvalidParams` that names it and what may stand there. VER-1 is of every other field. `[BOARD-25]`
- An op that cannot be made is refused with one of these as its `code`. The message names the op, the field, what was received and what is allowed. `[BOARD-6]`

| Code | Error | Meaning |
|---|---|---|
| `target_none` | `Conflict` | No element has the id. The message names some that do. |
| `id_taken` | `InvalidParams` | An element has or had the id. |
| `attribute_unknown` | `InvalidParams` | An element of the kind has no such property. |
| `attribute_missing` | `InvalidParams` | A `line` without `from` or `to`, a `pen` without `points`, or a `picture` without `file`. |
| `end_unfit` | `InvalidParams` | A line cannot be bound to that element, both its ends would be at one, or it is to be placed and follows what it is bound to. |
| `file_none` | `Conflict` | The page has no file with the id. |
| `parent_unfit` | `InvalidParams` | What is not a group holds nothing. |
| `parent_cycle` | `InvalidParams` | An element would be in itself. |
| `at_twice` | `InvalidParams` | Both the op and one of its elements say where the element goes. |
| `guard_missing` | `InvalidParams` | The op needs an `ifHash`. |
| `guard_mismatch` | `Conflict` | A hash does not match the element as it is now. |
| `limit` | `LimitExceeded` | The board would hold too many elements, or one too deep in others. |

- `findings` lists what the agent may want to mend among what the edit touched: two elements that overlap, words that do not fit, with the size that would hold them, a line that crosses an element it is not bound to, and an element far from all others. `shown` is the first 20 and `more` counts the rest. A finding never refuses an edit. `[BOARD-7]`
- A read of the board has one line for each element that is there, in the order they are painted, with its id, hash, kind and box. `[BOARD-8]`

### 5.9 Decks

A deck is a page of a type whose collection `deck` is live under the model `deck` and whose collections `slides` and `words` are live under the models `slide` and `words` (section 6.5). An agent reads and writes slides as HTML and CSS, and edits them by op.

```ts
type DeckPlace =
  | { deck: true }
  | { section: string }
  | { slide: string }
  | { element: string };

type DeckSide = "before" | "after" | "start" | "end";

type DeckThings =
  | { section: string }
  | { slide: string }
  | { slides: string[] }
  | { element: string }
  | { elements: string[] };

type DeckWhere = {
  where: { kind?: string; class?: string; slide?: string; section?: string };
};

interface DeckQuote {
  find: string;
  nth?: number;
  within?: string;
}

interface DeckCells {
  element: string;
  row?: number;
  col?: number;
}

type DeckSettable =
  | DeckThings
  | DeckCells
  | DeckQuote
  | DeckWhere
  | { deck: true }
  | { theme: true };

type DeckWritten = { slide: string } | DeckCells | DeckQuote;

type DeckWorded = DeckQuote | DeckCells | { elements: string[] };

type DeckContent = { html: string } | { text: string };

interface DeckFill {
  layout: string;
  words?: Record<string, string>;
  notes?: string;
  id?: string;
}

type DeckInserted =
  | DeckContent
  | { slides: DeckFill[] }
  | { section: { title: string; slides?: string[]; id?: string } };

type DeckOp =
  | { op: "insert"; at: DeckPlace | DeckCells | DeckQuote; side: DeckSide; content: DeckInserted }
  | { op: "replace"; target: DeckWritten; content: DeckContent; ifHash?: string | string[]; force?: boolean }
  | { op: "delete"; target: DeckThings | DeckCells | DeckQuote; ifHash?: string | string[]; force?: boolean }
  | { op: "move"; target: DeckThings; to: DeckPlace; side: DeckSide }
  | { op: "copy"; target: DeckThings; to: DeckPlace; side: DeckSide }
  | { op: "set"; target: DeckSettable; style?: Record<string, string | null>; attrs?: Record<string, unknown> }
  | { op: "format"; target: DeckWorded; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean; code?: boolean; highlight?: string | false; color?: string | false; link?: string | false };

type DeckView =
  | { kind: "outline" }
  | { kind: "slide"; id: string }
  | { kind: "element"; id: string }
  | { kind: "search"; text: string }
  | { kind: "since"; seq: number }
  | { kind: "theme" };
```

| Id | Tool | Input | Output |
|---|---|---|---|
| `[DECK-31]` | `deck_edit` | `{ opId, pageId, ops: DeckOp[] }` | `{ seq: number, text: string, notices: string[], layout?: string }` |
| `[DECK-32]` | `deck_read` | `{ pageId, view: DeckView }` | `{ seq: number, text: string }` |

| Op | Does |
|---|---|
| `insert` | Adds slides, a section, elements to a slide, or words beside others |
| `replace` | Writes a slide, an element, a cell or quoted words anew |
| `delete` | Removes slides or elements, with what they hold, a section without its slides, or quoted words |
| `move` | Reorders or regroups slides, sections or elements |
| `copy` | Adds slides or elements like others, with ids of their own |
| `set` | Changes the properties it names and no others |
| `format` | Styles words |

- A Store lists both tools exactly when `state.models` has `deck` and `slide`. `[DECK-1]`
- An edit has at least one op. It is one commit of all its ops or none, over as many slides as they name. Every target is the one in the deck as it was before the first op, or one that an earlier op of the edit names. `[DECK-2]`
- On a page that is no deck they return `InvalidParams`, which says what to call instead. A deck nobody has written yet has no slides. `[DECK-33]`
- The sides `before` and `after` of a slide or an element are beside it, and `start` and `end` are in it. `{ deck: true }` has only `start` and `end`. HTML that goes beside a slide, in a section or in the deck is slides, and any other is elements. What goes beside a slide is in the section of that slide. `[DECK-34]`
- A `<section>` and an element may bring an `id` that nothing in the deck has or had. Without one they get one. `[DECK-35]`
- A `replace` keeps what it can: an element that has the `id` and the kind of one that was there is that one, and changes only in what differs. Of a `replace` of one element, the first of its kind that brings no `id` is that element. The first `<section>` of a `replace` of a slide is that slide, and the others follow it. `[DECK-36]`
- Elements go to another slide with a `move` and keep their ids, unless that slide had an id before: then a notice says which is new. `[DECK-37]`
- Rough: what someone else writes to an element on the slide that it left, not knowing that it moved, does not follow it, but for what it holds (section 6.6). The notice of THING-5 tells them.
- A `set` of a slide or an element takes properties of section 6.5 as `style`, one by one and no shorthand. `background-color` is `background`. Its `attrs` are the attributes there, `class`, the names of styles with a space between, and of a slide `skipped` and `notes`, which are HTML as in an `<aside>`. A `set` of the deck takes `title`, `size` and `cover` as `attrs`, of a section `title`, and of the theme `colors`, `fonts`, `kinds`, `styles` and `layouts`, each by name. `null` removes what it is set to. Notes that a `set` writes over are in a notice. `[DECK-38]`
- A `set` of the theme changes every slide that shares what it names, in one commit and one document. So one `restore` of `main` in `deck` takes it back. A restyle goes there, and not to each slide. `[DECK-48]`
- An edit after which something names a colour or a font that the theme does not have returns `token_none`, unless it named it before. The message says who names it. `[DECK-49]`
- A notice says which slides and elements have a value of their own where the theme changed, and so stay as they were, and which had a style that is gone, layouts too. `[DECK-50]`
- A layout is the HTML of one `<section>`, by its name in the theme. It is read as a slide when it is set, and kept with the styles it names. An element with an `id` is one to fill, its `id` is its name, and none of them is in another. Setting or removing a layout changes no slide. `[DECK-51]`
- A deck whose theme has no layouts has those of every Store: `title`, `section`, `title-body`, `two-columns`, `wide`, `numbers`, `big-number`, `picture-caption`, `quote` and `closing`. They are drawn with the colors `paper`, `ink`, `accent` and `muted` and the fonts `head` and `body` of the theme. Where the theme has none of the name, what all its slides have as background, color or font takes the place of `paper`, `ink` or the fonts. One that is used adds the colors, fonts and styles that are still missing, and a notice names the colors and fonts. In a deck without slides it also adds the looks of kinds that the theme does not have. In one with slides, the new slide keeps itself what the theme does not say of ground, color and words. Nothing that the theme has changes. When a deck gets its first layouts, a notice says that these are not there any more. `[DECK-52]`
- An `insert` of `{ slides }`, of which there is at least one, makes a slide of each layout it names. `words` says by name what goes in an element, as HTML. One picture, video, chart, drawing, shape or frame alone takes the place of the element, with its classes and its look under its own. An element that gets nothing is left out, with the boxes that hold only such elements, and a notice names it. The slide has ids of its own, and nothing of it leads back to the layout. `[DECK-53]`
- A fault in `words` or `notes` is said with the place in that text. A name that the layout does not have is refused with those it has. `[DECK-54]`
- An `insert` of `{ section }` adds a section and moves the slides it names into it, in their order. A section is not in another. A `delete` of one takes no hash: its slides stay where they are. `[DECK-55]`
- `find` is words of one text, as `doc_edit` has it (PROSE-6): of an element, an item, a cell or a paragraph of notes. `within` is a slide or an element. It is of the words before the first op, or else of those that an earlier op of the edit wrote. `text` in place of words changes only the letters that differ, so that those have the look they had. `html` is words in a line, read where they stand. `<li>` beside words of an item adds items. A `delete` of all the words of an item or of a paragraph of notes takes that away, and the items in it come up to its place. One of all the words of an element is refused: delete the element. `[DECK-56]`
- An `element` that is a table with `row`, `col` or both names a row, a column or a cell, counted from 1 and the header row first. They have the numbers they had before the first op, or when an earlier op wrote the table anew. A place that a merged cell takes names that cell. A `replace` is of one cell, and a `delete` of one empties it. A `replace` or a `delete` takes the hash of the table as `ifHash`, unless the cells are empty. `[DECK-57]`
- `<tr>` is inserted `before` or `after` a row or a column, or as rows at the `start` or `end` of a table. Beside a row it is whole rows. Beside a column it is a `<tr>` for every row the table has at that op, with only the new cells. Cells that do not fill the table are refused. A merged cell on both sides of what comes takes it in, and one gets narrower by a row or a column that goes. `[DECK-60]`
- `format` styles words, all of an element or of cells or those quoted: a style that is `true` or has a value is put on, one that is `false` goes, and any other stays. `[DECK-58]`
- A `set` of words or of cells takes a `style` whose values are read as those of HTML are, and no `attrs`. `[DECK-59]`
- `where` is every element of the deck that has all it names: a kind, a style, a slide that it is on, a section that its slide is in. `[DECK-39]`
- The `text` of an edit says what is new or changed: `@<id> <hash>` with a few words for each slide and, on a slide that was there, for each element, and `@gone <id>` for what is gone. `@order` has the ids of all slides when their order changed, `@deck` what the deck is, `@section` a section that is new or changed, and `@theme` says that the theme changed. The view `since` says the same of all that changed after a `seq`. `[DECK-40]`
- `since` beyond the log returns `ResyncRequired`, as `state/commits` does. `[DECK-41]`
- `outline` has a line for each section and each slide, and one with the layouts and the names in each. `slide` and `element` have the line of what they show and of each element right in it, then the HTML. `search` finds words, whatever their case and spacing, and `theme` is the `<style>` of what the slides share, then the HTML of each layout of the deck. `seq` is the last commit that was read. `[DECK-42]`
- `notices` says in words what an edit did that the agent may not expect. `[DECK-43]`
- An edit after which the deck is as it was is refused. `[DECK-44]`
- In `ops` and in `view`, a field or a value that is not of these types returns `InvalidParams` that names it and those there are. VER-1 is of every other field. `[DECK-45]`
- Not in this version, and refused by name with what to do instead: the op `restore`, the target `notes`, the content `markdown`, and the views `layout` and `at`. `[DECK-46]`
- An agent writes HTML and CSS: elements, a `<style>` of rules, and shorthands. The Store resolves them into the properties of section 6.5 and keeps no stylesheet. What cannot be stored is refused: the message names it, where in the HTML it is, and what may stand there. `[DECK-3]`
- A look that elements share, by a class or by what they are, becomes a style of the theme. An element stores only what differs from its styles. `[DECK-4]`
- New slides never change a style that the deck has. A style of the same name and the same look is that style. One of another look gets a free name, and a notice says which. A rule for `section` is for the slides sent with it, and a notice says so and names the `set` of the theme that is for all. Only a `set` of the theme changes what the deck shares. `[DECK-5]`
- A read of a slide is HTML that gives the same slide when it is written again. Every element in it has its `id`, its classes, and the properties in which it differs from them. `[DECK-6]`
- A `replace` or a `delete` of a slide or an element that an earlier op of the edit did not make takes its hash as `ifHash`, or `force: true`. The hash is of the deck as it was before the first op, and covers all that is in the slide or the element. Every other op merges with what others do, and takes none. `[DECK-7]`
- An op that cannot be made is refused with one of these as its `code`. The message names the op and the field, what was received and what is allowed, and for HTML the line and the column of each fault. `[DECK-8]`
- `layout` of an edit says what looks wrong on the slides that it made or changed: at most the first 100, in their order, looked at in one go. A change of what the theme had, or of the size of the deck, changes every slide. Without `layout` the Store looked and found nothing, or the edit left no such slide. `[DECK-81]`
- Its first line has the `seq` that the slides were looked at, and says so when that is later than the edit. Then there is a line for each `LayoutFinding`: the slide, its elements, the kind, what is wrong and what would mend it. `[DECK-88]`
- The Store asks its browser once the commit is stored, and waits for it at most 5 seconds. A finding never refuses an edit, and a browser that is missing, busy or broken never fails one: `layout` is then one line that says why nobody looked. `[DECK-89]`
- No `layout` is stored. The answer to a repeated edit (section 7.1) has the rest of the first result, and a `layout` of what the slides look like by then. `[DECK-90]`

| Code | Error | Meaning |
|---|---|---|
| `target_none` | `Conflict` | Nothing there has the id, or fits the `where`. |
| `guard_missing` | `InvalidParams` | The op needs an `ifHash` for each of its targets. |
| `guard_mismatch` | `Conflict` | A hash does not match what is there now. |
| `find_none`, `find_repeats`, `not_inline` | as in section 5.7 | The same of the words of a deck. |
| `overlap` | `InvalidParams` | An earlier op of the edit changed the words that are quoted. |
| `cell_none` | `Conflict` | The table has no such row or column. The message says how many it has. |
| `id_taken` | `InvalidParams` | Something has or had the id. |
| `parent_cycle` | `InvalidParams` | An element would go into itself. |
| `parent_unfit` | `InvalidParams` | An element would go into one that holds none. |
| `kind_unknown` | `InvalidParams` | There is no such kind. |
| `style_unknown`, `style_value` | `InvalidParams` | There is no such property or style, or it takes no such value. |
| `attribute_unknown`, `attribute_value`, `attribute_missing` | `InvalidParams` | The same of an attribute, or it must be there. |
| `op_form` | `InvalidParams` | What the op brings does not go with its target. |
| `no_change` | `InvalidParams` | The deck is already what the ops make it. |
| `limit` | `LimitExceeded` | A slide, the deck or the theme would hold too much. |
| `limit`, `tag_unknown`, `text_loose`, `css_form`, `at_rule`, `selector_unknown`, `token_none`, `words_box`, `cell_box`, `place_unknown`, `file_none`, `drawing_form`, `chart_form` | `InvalidParams` | The HTML cannot be kept. With several faults the code is that of the first. |

**The HTML of a slide.** Each slide is a `<section>`. The rules of every `<style>` apply by the order, the specificity and the inheritance of CSS, and so do its variables, units and sums. What a tag looks like is what a browser shows, but every margin and padding is 0, a size includes its padding and its border, a drawing is not cut at its box, and a border of cells is one.

| HTML | Becomes |
|---|---|
| `<h1>` to `<h3>`, `<p>`, `<ul>`, `<ol>`, `<pre>`, `<table>` | a `text` with that `tag` |
| `<div>` and its like, with only words in it | a `text` with no `tag` |
| `<div>` and its like, with more in it | a `group` |
| `<img>`, `<video>`, `<shape>`, `<line>`, `<chart>`, `<svg>`, `<frame>` | a `picture`, `video`, `shape`, `line`, `chart`, `drawing`, `frame` |
| an `<aside>` right in the slide, with no attributes | the notes, a paragraph for each `<p>` |
| words between two elements | a `text` of their own |
| an `<a>` in a flex group, or right in the slide, with only words in it | a `text` whose words are links |
| a picture in a `background` | a `picture` pinned behind what the element holds |
| `:root`, with colours and fonts as variables | the colours and fonts of the theme |

Rough: a picture behind a box may sit up to half a pixel off when its height is not whole. At the rounded corners of the box, its colour may show through the edge of the picture. The line under a link with a size of its own and a raised word in it is as thick as it is for the words around the link. When elements in a link give all its words one other colour, the line under them has that colour, and not that of the link.

Elements stand in the order in which CSS paints them. One that is pinned in an element that is not positioned stands where CSS measures it from. One that is pinned with no offset on an axis keeps its place among the others, as that is where it is, and gets a `z-index` when something would be painted over it. A grid that has no columns and only places what is in it is a flex group. The rows of a `<chart>` follow its attributes, which are one line of JSON, and an empty line.

A refusal names all faults at once, up to a hundred. A Store refuses as `limit` HTML of more than 200,000 letters, of more than 2,000 elements or of elements more than 24 deep. It may refuse other HTML that takes far more work than thirty full slides, and then says what most of the work is for.

## 6. Types

A type is an editor that many pages share. Its page is ordinary HTML that reads and writes state through section 4. Its schemas say what that state may contain, so a person using the editor and an agent using Store tools work on the same validated data.

```ts
interface TypeInfo {
  typeId: string;
  version: number;
  title: string;
  description: string;
  topics: string[];
  collections: Record<string, { schema: JsonSchema } | { live: string }>;
  exports: Record<string, { title: string; mimeType: string; extension: string }>;
  updatedAt: string;
}

interface TypeContent {
  html: string;
  csp?: McpUiCsp;
  permissions?: McpUiPermissions;
}
```

`guides` teach an agent to fill a page of this type, each text one topic, so that an agent loads only what its task needs. `topics` names them. `schema` is a JSON Schema (2020-12) for the `data` of documents in that collection. `live` makes it live under the model it names (section 4.2), which says what its documents hold in place of a schema. `exports` lists the file formats the type's page can produce, such as a deck as `pptx`. A model makes those of its live collection in the Store (section 4.4). `pdf` and `png` are kept for files of any page (section 4.4).

| Id | Tool | Input | Output |
|---|---|---|---|
| `[TYPES-1]` | `types_publish` | `{ opId, typeId, baseVersion, title, description, guides: Record<string, string>, collections, exports, content: TypeContent }` | `TypeInfo` |
| `[TYPES-2]` | `types_get` | `{ typeId, version? }` | `TypeInfo & { guides: Record<string, string>, content: TypeContent }` |
| `[TYPES-3]` | `types_list` | `{ cursor?, limit? }` | `{ types: TypeInfo[], nextCursor?: string }` |
| `[TYPES-16]` | `types_guide` | `{ typeId, topics: string[] }` | `{ guides: Record<string, string> }` |

- `types_publish` follows the `baseVersion` rule of `pages_publish`, and a published type version never changes. `[TYPES-4]`
- Only a type's owner can publish a new version of it. Any MCP principal can read a type and publish pages of it. `[TYPES-5]`
- `types_list` orders by `typeId`, ascending by code point. `[TYPES-6]`
- A page whose content has `kind: "type"` renders that type version's `html`, `csp` and `permissions`. `[TYPES-7]`
- `pages_publish` with a type or type version that does not exist returns `NotFound`. `[TYPES-8]`
- In the `page` scope of a typed page, a commit that puts or merges a document into a collection the type does not declare, or whose `data` does not match that collection's `schema`, returns `InvalidParams`. The type version is the one the page names when the commit arrives. `[TYPES-9]`
- A page moves to a newer type version only by publishing a new page version that names it. `[TYPES-10]`
- Documents already stored are not checked again when a page moves to another type version. `[TYPES-11]`
- A collection is live under one model in every version of a type or in none. `types_publish` that changes this returns `InvalidParams`. A version that leaves the collection out does not change it: its documents stay live. `[TYPES-12]`
- `state.models` names the models a Store has. A `live` that is none of them returns `InvalidParams`. `[LIVE-15]`
- A key of `exports` is an id, as in section 2.1, other than `pdf` and `png`. Any other key returns `InvalidParams`. `[TYPES-13]`
- A `schema` that is not valid JSON Schema 2020-12, or that refers to anything outside itself, returns `InvalidParams`. `[TYPES-14]`
- A `schema` larger than `maxSchemaBytes`, as UTF-8 JSON without whitespace, returns `LimitExceeded`. `[TYPES-15]`
- A key of `guides` is a topic. `topics` are the keys, ascending by code point. `[TYPES-17]`
- `types_guide` returns the guides of the current version of a type that `topics` names. A topic the type does not have returns `NotFound`, whose `message` names those it has. `[TYPES-18]`
- A refusal of a tool that has a `code`, on a page of a type, has as `topic` the first topic whose guide, in the current version of the type, holds the `code` in backquotes. When none does, it has no `topic`. `[TYPES-19]`

### 6.1 The prose model

`prose` is the model of text. A state and an update are those of [Yjs](https://docs.yjs.dev) 13, in version 1 of its update format. The Yjs document has four roots: a `Text` named `prose`, and three of the type `Map`, `again`, `spans` and `look`.

- The text holds letters, atoms and markers. The attributes of letters and atoms are the marks `bold`, `italic`, `underline`, `strike`, `code`, `highlight` and `color`, with a `color` each. An atom is what stands in a line for itself and is no word: an embedded JSON object, whose `kind` is of the table of atoms below and whose other entries are the fields of that kind, all of them and no more. It never changes: another atom takes its place. What this section says of letters holds for atoms too. A marker is an embedded `Map`: `type` names a block of the table below, and its other entries are the attributes of that block. It ends the block, which holds the letters since the marker before. `look` is how the document looks: it has what `DocLook` has, and no more. A `merge` that would leave anything else, anywhere, or an item that Yjs could place elsewhere on another replica, returns `InvalidParams`: one that does not stand after the item it names on its left and before the one it names on its right, or that has between them letters or markers of another client that its writer had, as those items or the items they name show. What its writer wrote itself, as Yjs's undo writes it, stands where Yjs puts it. `[PROSE-12]`
- `again` says which letters, atoms and markers, here called letters, were written in place of which. An entry `by.copy`: `length.client.clock`, of strings of decimal numbers without leading zeros, says that the letters of the client `by` from the clock `copy` on, `length` of them, are copies of those of `client` from `clock` on, written in place of them: an entry names the copy that was replaced, which may be one of another itself. A letter is the first that its entries lead to, from each copy to the one it replaced. A `merge` returns `InvalidParams` when its update changes or deletes an entry, or brings one that is not of this form, whose `by` is not the client that writes it, whose `length` is 0, whose letters are among those it names, after which letters are in place of each other, that names clocks the document does not have once the update is merged, or whose letters or atoms read otherwise than those it names. What those read is told by the document, by a copy of them that stood in it before, or by the updates that the Store keeps. Until an entry arrives its letters are no copies: the document holds both, and a delete takes only the one that it names. `[PROSE-26]`
- `spans` says which letters and markers have a mark that must stay with them: in a Yjs text the attributes of letters can spread to others, or be lost, when people write and delete at once. An entry is a JSON object that names its mark: its `kind` is of the table of spans below, `runs` says the letters, and its other entries are the fields of that kind, all of them and no more. `runs` is one or more of `client.clock.length`, with a space between, each the letters of a client from a clock on, as `again` names them. An entry has at most 400 runs: an editor says a span of more in several entries, and adds letters to an entry of its own only when they follow its last letters, and only while the entry stays within that. A letter has the mark when the letter that it is, by what `again` says, is in a run. So a letter keeps it that is moved, or that an undo or a restore writes again, and letters typed between do not have it until an editor says so. What a marker has is said of its block, its row or its cell: that of `ins` and `del` on a block of text is of its end alone. An entry with `over` says that its letters do not have that mark, whatever other entries say. An editor that decides on a suggestion writes it, so that the decision holds over what the author goes on to write: `true` for the letters that stay, and `"gone"`, which changes no mark, for those that the decision takes away, so that a Store can tell it from the opposite one, and can take them away where they stand elsewhere by then. An undo of the decision, or a `restore` that brings letters back, takes them out of that entry. An editor takes a link or a comment from letters by writing the entry without them. Of the markers that have one thread, as when two people split a block and join it at once, the first in the text has it. When an undo or a `restore` takes that marker, or a `merge` takes it or gives it to another block, its writer says the thread of the one that has the id of the block then. Of two spans of a kind that a letter has once, it has the one whose key sorts last. The key is free to choose: `client.clock`, of the next letter that its writer would write, is of no other entry. A `merge` returns `InvalidParams` when its update brings an entry that is not of this form, or that names clocks the document does not have once the update is merged. `[PROSE-34]`
- A Yjs client of 2^32 or more is a Store's: Yjs gives an editor a smaller one. A `merge` whose update holds a struct of such a client that the document does not hold, or a clock or a delete beyond 2^32, which no editor reaches, returns `InvalidParams`. The names an update writes under (LIVE-16) are the Yjs clients of its structs. A `merge` whose update has other letters than the document at a client and clock returns `InvalidParams` with the `code` `writer_taken`: no letter is taken for one that is saved. `[PROSE-20]`
- Letters that no marker of a `textblock` ends, at the end or before a block that holds no letters, are a paragraph. The Store gives them a marker, with a notice. `[PROSE-13]`
- An editor splits a block by inserting a marker, which ends the first half and takes its id, and joins two by deleting the marker of the first; the marker that stays takes its id. It never writes again a letter the document holds, but where Yjs's undo and redo, or a restore, write new letters for those they bring back, where blocks move, or where a chip takes the place of one of the same `kind`, such as a date with another day: their writer says in `again` which copies those replace. For an undo or a redo that is the copy that it took away, or the one that it takes away next, or else the one it brings back: what it brings back is saved before the copy that stood in its place goes. Copies of one letter are those that `again` leads to one client and clock, and that read the same, where a chip reads as its `kind`; a marker is the same as another by what `again` says alone. Only a Store drops a copy for being one: after a merge it leaves, of the copies of a letter, the first in the text that none was written in place of, or the first of all when there is no such copy, and deletes the others, so a block that two people move is there once. So a copy that its editor is about to replace is never the one that is left. Until the Store answers an editor may show a letter twice, and it drops neither: when a person deletes a letter, or undoes typing it, the editor deletes every copy of it that they see. An undo, or a redo, takes back what its person did and leaves what others did since. Someone who undoes typing sees those words go, wherever another person has put the block by then: what others wrote in it stays, and so does the block, where it was put. Someone who undoes a move sees a block that another person has moved since stay where that one put it. Letters typed at the end of a block stand before its marker, and a block added after it stands after the marker, so neither moves into the other. A letter is an extended grapheme cluster of Unicode, such as an emoji: an editor and an edit write it whole and delete it whole. `[PROSE-19]`
- The caret of an editor stays right behind the letter it stands behind, or at the start of its block, whatever others write there, so what each of several people types at one place stays whole. `[PROSE-61]`
- A table is written with a marker before each of its parts: one of the `table`, one of each `row` and one of each `cell`, whose blocks of text follow it, and one of the `end` after the last. What stands in a table before its first row or cell belongs to the first one after it, or, when the marker of a row or a cell was removed, to the cell before. `[PROSE-27]`
- Several updates that put in or take out a table do so by rows, for the Store removes what is left of one that is not whole: the table, its first row and its end come first and go last. A table that moves comes whole, under another id, before the old one goes, and then takes the id of that one. Rows that a merged cell reaches go together. A column that comes or goes by several updates also does so by rows: while a row has no cell of its own in it, the one above reaches it. An agent's edit that leaves rows that go together larger than they were, and too large for one update of `maxUpdateBytes`, is refused as `row_too_large`. `[PROSE-46]`
- An update that writes letters or markers which are suggested says so of them in its own `spans`. So when a large suggestion takes several updates and some are lost, what arrived is a smaller suggestion, and never words that look accepted. `[PROSE-47]`
- What accepts or rejects suggestions is one update, with the entries that say what it decided. An editor does not make a decision that would be larger than `maxUpdateBytes`, or that could not be undone in one such update, and tells the person (LIVE-18). An agent's is refused as `decision_too_large`. `[PROSE-48]`
- An editor never sends an update that brings letters back without the one that says which letters they are. `[PROSE-49]`
- Every block and every row has an `id` that no other block of the document has. The Store gives one to a block that has none, an empty one, or one that an earlier block has. `[PROSE-14]`
- After a merge, every place of a table is in one cell, and every cell names its `column`. A row that someone added while another person added a column gets a cell in it. A column that someone removed while another person added a row is removed from that row too, and its words go to the cell beside them. Of overlapping merged cells, each one shrinks until none covers another. A row or a cell that someone brings back by undoing that they removed it, after a `restore` or a move wrote the table again elsewhere, goes into the table as it is now, after what it stood after. A table without rows or columns is removed, and so is a marker of a table that is not whole. A cell that is there twice stays once, with the threads of both. What is written in a cell that goes stays in one beside it, or in paragraphs when no table is left. A table holds at most 10,000 cells: a `merge` that would leave more returns `InvalidParams`. `[PROSE-25]`
- An edit, or a `restore`, leaves every block, letter and atom that stays what it was to Yjs, so that it merges with what others write meanwhile. `[PROSE-15]`

| Element | Attributes beside `id` and `depth`, a whole number from 0 to 23 |
|---|---|
| `textblock` | `kind` (`paragraph`, `heading`, `bullet`, `ordered`, `check`, `toggle`, `quote`, `code` or `footnote`), `level`, `checked`, `start`, `language`, `align` |
| `divider`, `contents` | none |
| `pending` | `intent`, what is to be written there |
| `picture` | `file`, the id of a file of the page; `alt`, `caption`, `width`, `align` |
| `embed` | `url`, the link of the page it shows |
| `table` | `header`, whether its first row is one |
| `row` | `id`, and no `depth` |
| `end`, where a table ends | none, and no `id` or `depth` |
| `cell` | `column`, its id among the columns of its table; `colspan`, `rowspan`, `align` (`center`, `right`), `color`, `width`; no `id` or `depth` |

| Atom | Fields |
|---|---|
| `footnote`, the number of a footnote | `note`, the `id` of the block of its note |
| `date`, a chip | `day`, as `YYYY-MM-DD` |
| `mention`, a chip | `id`, of a viewer |
| `pick`, a chip | `enum`, the id of a document of `enums`, and `option`, the id of one of its options, or empty when none is chosen |
| `tab`, a chip | `tab`, the id of a tab |

| Span | Fields |
|---|---|
| `link`, once for a letter | `href` |
| `comment`, a thread on it | `thread`, the id of the thread |
| `ins`, proposed to come; `del`, to go | `s`, the id of the suggestion, five of `a` to `z` and `0` to `9`; `by`, its author, the id of a viewer or `agent`; `name`, what the author is called, or `null` |
| `set`, proposed to change | those of `ins`, and `to`, the attributes it would have |
| `move`, proposed to go elsewhere | those of `ins`, and `after`, the `id` or `column` of what it would stand after, or nothing for the first place |

The words of a slide are written so too (section 6.5), and have what a document has not: the marks `script`, with a `position` (`super` or `sub`), and `look`, with its `css`; a `look` on a `textblock` or a `cell`; and `header`, which is `true`, and `classes` on a `cell`. A `merge` that brings one of these into a document of `prose` returns `InvalidParams`. `[PROSE-60]`

### 6.2 Things

A live document can hold things: what has an id, a kind and a place, such as the elements of a board. A state and an update are those of Yjs 13, as in section 6.1, and every root is a `Map` whose entries hold one JSON value each. Those of a thing have the keys `id/property`.

- A thing is there when it has a `kind` and a `place`, and is not `gone`. Other entries of one that is not there are kept and have no effect. `[THING-1]`
- A `place` is `{ parent?, order }`. Things with one `parent`, and those with none, stand in the order of their `order`, compared by code unit, and then of their id. An `order` is 1 to 1,024 letters and digits and does not end in `0`. An edit that finds no order between two things is refused with the `code` `limit`, and says which of them to move first. `[THING-2]`
- A move writes a `place` and nothing else, so whatever else is written to the thing at the same time stays. Of two moves of one thing one stands, whole. `[THING-3]`
- A delete sets `gone` on the thing and on all that is in it. An undo of it takes `gone` away again. `[THING-4]`
- A `merge` that changes a thing which was `gone` before it, and leaves it `gone`, is kept, and a notice names the thing. `[THING-5]`
- A model says which kinds of things hold others. A thing whose parent is gone, is not there or holds nothing reads as if it stood right after that parent, or where its own `order` puts it when that parent has no place. Nothing is written, so it is back in its parent when the parent is back. The way up passes at most 64 such parents: what has more above it, or comes back to itself, stands where its own `order` puts it, in nothing. `[THING-6]`
- A `merge` that would leave things in each other puts each of them that it moved back where it was, with a notice. When that leaves others in each other, everything that it moved goes back. `[THING-7]`
- The `kind` of a thing does not change. A `merge` that gives a thing that is there another one returns `InvalidParams` with the `code` `id_taken`. `[THING-8]`
- A `restore` leaves every entry as the revision has it. What others write meanwhile merges with that. `[THING-9]`

**Checks.**

- A `merge` that brings a root, a key or a value that is not of the model returns `InvalidParams`. Its message names the entry, what it holds and what it may hold. `[THING-10]`
- PROSE-20 holds for these models too, and so does its `writer_taken` for a value in place of a letter. `[THING-11]`
- A Store may limit how many things a document holds. A `merge` that leaves more than it found and more than that returns `LimitExceeded`, and so does one that leaves a thing more than 64 deep in others. `[THING-12]`
- The hash of a thing is eight digits of its properties and of what it holds, in order. Its id and its place are no part of it. `[THING-13]`

### 6.3 The board model

`board` is the model of a whiteboard. The collection `board` holds one document, `main`. A state and an update are those of Yjs 13, as in section 6.1. The one root, `elements`, holds things (section 6.2).

- The elements are things. Only a `group` holds elements, and it may hold any. `[BOARD-9]`
- `at` is `[x, y]`, the top left corner, and `size` is `[w, h]`. Each is one entry, so of two writes one stands whole. They are whole numbers of board units, of which one is a CSS px at 100%: a coordinate is from −1,000,000 to 1,000,000, and grows to the right and downwards, and a side from 1 to 20,000. Coordinates are of the board, whatever group holds the element. `[BOARD-10]`
- The kinds and their properties are those of the table. A `merge` that brings another returns `InvalidParams`, naming the entry and what it may hold. `[BOARD-11]`
- `from` and `to`, the ends of a line, are each `{ element }` or `{ x, y }`. A line is there only while each element it names is there and is a `sticky`, `text`, `shape` or `picture`, and while its ends are not at one element. `[BOARD-12]`
- `points` is 1 to 2,000 steps `dx,dy` of whole numbers with a space between, the first from `at`. `[BOARD-13]`
- `text` is at most 4,000 characters. Two writes of it do not merge: one stands. `[BOARD-14]`
- A Store may limit the elements of a board, as THING-12 says. `[BOARD-15]`
- A colour is a name of the palette. The view says what each looks like. `[BOARD-16]`

| Kind | Properties, each with what it is when it is not written |
|---|---|
| `sticky` | `at` `[0, 0]`, `size` `[200, 200]`, `fill` `yellow`, `text` empty, `text-size` `m`, `text-align` `center` |
| `text` | `at` `[0, 0]`, `size` `[240, 50]`, `color` `black`, `text` empty, `text-size` `m`, `text-align` `left` |
| `shape` | `shape` `rect`, `at` `[0, 0]`, `size` `[160, 80]`, `fill` `none`, `color` `black`, `stroke-width` `medium`, `stroke-style` `solid`, `text` empty, `text-size` `m`, `text-align` `center` |
| `line` | `from`, `to`, `head` `end`, `color` `black`, `stroke-width` `medium`, `stroke-style` `solid`, `text` empty |
| `pen` | `at` `[0, 0]`, `points`, `color` `black`, `stroke-width` `medium` |
| `picture` | `at` `[0, 0]`, `size` `[320, 240]`, `file`, `alt` empty |
| `group` | none |

The values of each are those of `BoardProperties` in section 5.8. `thin`, `medium` and `thick` are 1, 2 and 4 units, and `s`, `m`, `l` and `xl` are 14, 20, 28 and 40. An element without its `from`, `to`, `points` or `file` is not shown and is in no read. `[BOARD-26]`

- A line ends 4 units before the outline of each element it is bound to, on the way between their centres. Where there is no room for it, it has no length. It follows them with no write. Lines between the same two elements, either way, lie beside each other in the order of their ids, as far apart as their words need and the elements have room for. `[BOARD-19]`
- Words have the box of a `text`, that of a `sticky` or a `rect` less 12 at each side, 76% of the width and 64% of the height of an `ellipse`, and 60% and 40% of a `diamond`. An agent is told of words that do not fit there. A `text` or a `shape` that an agent makes without a `size` is as large as its words need: at most 400 wide, unless lines of that width would make it higher than a side may be. `[BOARD-32]`
- An undo takes back only what its viewer wrote, and leaves what another wrote to the same property since. `[BOARD-21]`

### 6.4 The type of whiteboards

- The view draws the board from its document alone. Nothing of a board runs or is loaded from an address. `[BOARD-17]`
- A view opens with the whole board in sight, at 100% at most. `[BOARD-18]`
- A gesture of a person is one commit, and one step of their undo. `[BOARD-20]`
- An area that a person draws selects what it touches. `[BOARD-38]`
- What others write shows during a gesture, which goes on with what is left of what it holds, and ends without a commit when nothing is. `[BOARD-34]`
- When a commit of a person fails for good, the view reads the board anew, says that the change was not saved, and no longer offers to undo what came before. `[BOARD-35]`
- What a person pastes is checked as what anyone writes. Its elements get new ids, and lines between them stay bound. An end bound to an element that is not copied lies where it was. `[BOARD-36]`
- A picture that is pasted on another page has its file copied there. Where that fails the picture is shown by its words, and the person is told. `[BOARD-37]`
- Words that do not fit a sticky or a shape are shown smaller, down to 10. Nothing is written for it. `[BOARD-22]`
- A view writes a change of more than `maxUpdateBytes` as several updates (LIVE-12), and no pen stroke needs more than one. `[BOARD-23]`
- A view shows where each other viewer points, what they have selected and which element they type in, from presence. `[BOARD-24]`

### 6.5 The models of a deck

`deck` is the model of what the slides of a deck share, `slide` the model of one slide, and `words` that of what one element says. The collection `deck` holds one document, `main`, and the collection `slides` one for each slide, whose id is that of the slide. A state and an update are those of Yjs 13, as in section 6.1. Every root of `deck` and `slide` is a `Map` whose entries hold one JSON value each.

| Model | Root | Key | Holds |
|---|---|---|---|
| `deck` | `deck` | `title`, `size`, `cover` | The title, `16:9` (1920 × 1080 px) or `4:3` (1440 × 1080 px), and the id of the slide that stands for the deck |
| | `tokens` | a name | `{ color }` or `{ font }`, which a property names as `var(--name)` |
| | `kinds` | `kind/property` | The look of every element of a kind, such as `h1/font-size` |
| | `styles` | `id/property` | The styles that elements name, in the order they apply: the `name` and the look of each |
| | `layouts` | a name | The HTML of a `<section>`, of at most 20,000 characters, that new slides are made from (section 5.9) |
| | `outline` | `id/property` | The slides, which may be `skipped`, and the sections, each with a `title` |
| `slide` | `slide` | a property | The look of the slide, its `transition`, `lang` and `dir` |
| | `elements` | `id/property` | What is on the slide |

**Things.** The roots `styles`, `outline` and `elements` hold things (section 6.2). A section holds slides, and a `group` or a `shape` holds elements. A Store may limit how many elements a slide holds, how many slides and sections a deck, and how many styles a theme, as THING-12 says.

**Looks.** A look is a set of properties named as in CSS. Each value has one form, which is CSS too.

| Properties | Values |
|---|---|
| `position` | `relative`, in the flow, or `absolute` |
| `left` `top` `right` `bottom` `width` `height` `max-width` `min-height` | px or %; `auto`, `fit-content` or `none` where CSS has it |
| `z-index` | a whole number, for an element in the flow |
| `margin-top` and the other three, `padding-top` and the other three | px |
| `display` `flex-direction` `row-gap` `column-gap` `justify-content` `align-items` `align-self` `flex-grow` `flex-shrink` `flex-basis` `grid-template-columns` `grid-column` | as in CSS; `display` is `block`, `flex` or `grid` |
| `background` | a colour, or gradients, each with a place and a size, and then a colour |
| `border-top` and the other three | a width, `solid`, `dashed` or `dotted`, and a colour |
| `border-top-left-radius` and the other three | px or % |
| `box-shadow` `opacity` `filter` `transform` `mix-blend-mode` | one shadow; 0 to 1; `blur()`; `rotate()`; a mode |
| `object-fit` `object-position` | how a picture fills its box |
| `color` `font-family` `font-size` `font-weight` `font-style` `font-variant-numeric` `line-height` `letter-spacing` `text-align` `text-transform` `text-shadow` `text-decoration` `text-decoration-color` `text-decoration-thickness` `white-space` `text-wrap` `writing-mode` | as in CSS; `text-shadow` is one shadow; `text-wrap` is `wrap`, or `balance`, which makes the lines of a title about as long as each other |
| `vertical-align` | of a cell of a table |

- A length is in px of the canvas, a colour is hex in lowercase or `var(--name)`, and a shorthand is no property: each side and each corner is one of its own, so two people who change two of them both keep theirs. `[DECK-21]`
- An element has a look of its own over the styles it names. An entry `class/<id of a style>`, which is `true`, names one, so two people can each add one. Styles apply in the order of the theme, the look of its kind before them. `[DECK-22]`
- Two styles of one `name` read with different names: a later one has `-2`, or the next free number, after its own. `[DECK-23]`

**Elements.** Every element may have `step`, from 1, the click it appears at, `enter` (`fade`, `rise` or `pop`), `locked`, `lang` and `dir`. An attribute that is not of its kind is refused as THING-10 says. `[DECK-24]`

| Kind | Attributes |
|---|---|
| `text` | `tag`: `h1`, `h2`, `h3`, `p`, `ul`, `ol`, `pre` or `table` |
| `group` | none |
| `picture` | `file`, `alt`, `crop-top` and the other three, in % of the picture |
| `video` | `file`, `poster`, `alt`, `sound`, `loop`, `start` (`click` or `auto`) |
| `shape` | `shape` (`rect`, `rounded`, `ellipse`, `diamond`, `triangle`, `arrow`, `star` or `callout`), `alt` |
| `line` | `from` and `to`, each `{ element, side? }` or `{ x, y }`, `route` (`straight`, `elbow` or `curve`), `head` (`none`, `start`, `end` or `both`), `alt`. Its `border-top` draws it |
| `chart` | `mark` (`bar`, `line`, `area` or `point`), `x`, `y`, `title`, `stacked`, `range`, `colors`, `labels`, `axis`, `unit`, `highlight`, `alt` |
| `drawing` | `alt` |
| `frame` | `page`, the `pageId` of another page, `alt` |

**Words.** A document of `words` is text, with the states and updates of section 6.1 and all that holds for them there, but only what this table has. `[DECK-102]`

| What | Has |
|---|---|
| `textblock` | `kind` `paragraph`, `bullet` or `ordered`; `depth` from 0 to 8; `look` |
| `table` | `depth` 0 and `header` `false`, for each cell says whether it is a head |
| `cell` | `colspan`, `rowspan`, `header`, `look`, and `classes`, the ids of its styles with a space between |
| Marks | `bold`, `italic`, `underline`, `strike`, `code`, `script`, `link`, `look` |

- A `look` is CSS: properties of the table of looks above, each once, as `name:value`, ascending by code unit, with `;` between. `[DECK-103]`
- The `tag` of a text says how its words are read. Of a `table` they are the rows, of a `ul` or an `ol` each block is an item, and of any other tag all blocks are one text, with a line break between two. Words of a `table` that are in no row are a row each. `[DECK-104]`

### 6.6 The type of slides

A page of the type `slides` is a deck. Its collections are `deck`, `slides` and `words`, live under the models of section 6.5, and `data`. What an element says is the document of `words` with its id, and the notes of a slide are the one with the id of the slide, a paragraph each. The rows of a chart are the document of `data` with its id, `{ csv }`, and the source of a drawing is `{ svg }`.

- Nothing in a deck, be it a slide, a section, a style or an element, gets the id that another of them has or had. `[DECK-99]`
- What makes elements writes what they hold in the same commit, and no document of `words` or `data` but theirs. So of two who add to one slide at once both keep all that they added. `[DECK-100]`
- A delete leaves what an element holds where it is, so an undo brings the element back with it, as it was last written. `[DECK-101]`
- Two who write in one element at once both keep what they wrote: whoever makes an element say something else writes only what differs. `[DECK-105]`
- Rough: of two who write the rows of one chart or the source of one drawing at once, one stands, whole.

- The view draws a slide from its documents alone, at the size of the deck, and then scales it to the room there is. So a slide looks the same on the stage, in a show, in the strip of slides and in a picture of `pages_render`. `[DECK-25]`
- Nothing of a slide runs, is loaded from an address, or has an effect on the view around it. A drawing keeps only what a drawing may have. A `frame` shows its `alt` in place of the page. `[DECK-26]`
- A line ends at the boxes of the elements it names, as they are laid out. It is not drawn while one of them is not there. `[DECK-27]`
- A view shows a commit as one change, over however many slides. It stays at the slide that a person is at, or at the one that takes its place when that is deleted. `[DECK-28]`
- A view shows the first slide as soon as it has what that slide holds, and the others once it has all of the deck. Nothing can be changed before that. `[DECK-106]`
- A view that could not read a document reads the deck anew after `syncIntervalMs`, and shows what it had until then. `[DECK-29]`
- A show passes over the slides that are `skipped`. After the last one it shows that it ended, and goes on from there to leave. `[DECK-30]`

A person who may write the page changes the deck in the same view:

- Who may only read gets nothing to change the deck by, and neither does a picture of `pages_render`. `[DECK-61]`
- What a person does until they let go, be it a drag or a key that is held, is one commit and one step of undo. It writes only the properties that it changes. `[DECK-62]`
- An undo takes back the last step of this person in this view, over however many documents, of which something is left: what another wrote to the same property since stays. A redo does it again until the person does something else. `[DECK-63]`
- A pinned element that is dragged gets another `left` and `top`. One in the flow gets another place among those beside it. One that is dragged out of what it stands in becomes pinned on the slide where it is dropped, with the look that it had from there. `[DECK-64]`
- A resize or a turn of a pinned element leaves what is opposite the handle, or its middle, where it is. What is pinned in a group grows with the group. `[DECK-65]`
- Grouping and ungrouping leave every element where it shows. `[DECK-66]`
- An element that is `locked`, or stands in one that is, can be selected and not changed. `[DECK-67]`
- What others write shows during a drag, which goes on with what is left of what it holds, and ends without a commit when nothing is. `[DECK-68]`
- When a commit of a person fails for good, the view reads the deck anew, says that the change was not saved, and no longer offers to undo what came before. `[DECK-69]`
- What a person pastes is checked as what anyone writes. Its elements get new ids, and lines between them stay bound. `[DECK-70]`
- The slides of a deck are added, moved, duplicated, skipped and deleted in the strip. A new slide looks as the one that it comes after. `[DECK-71]`

**What looks wrong on a slide.** The view measures the slide that it draws, and reports a `LayoutFinding` for each fault below, in this order. Its findings are advice: a slide with faults is stored and shown like any other. What is meant to be so is no fault. Words that blend with what is behind them, and words of 150 px or more that are half clear or clearer, are decoration: only their absence counts.

- `off_canvas`: some words of an element are past an edge of the slide, by `past` px at each edge. So a background, a picture or a shape may go past the edges, and it is a fault only when none of it is on the slide. A chart must be on it whole. `[DECK-82]`
- `near_edge`: some words of an element are less than 16 px from an edge of the slide, and none are past one. Words of 150 px or more are set large on purpose and do not count. `gap` is how far the nearest are from each such edge. `[DECK-107]`
- `overflow`: the words of an element, or an element in it, go past its box. `content` is the size that would hold them. An element that is pinned, offset, turned or has a margin under 0 is put there on purpose. Where nobody sees the box, words may go past it by a quarter of their size. `[DECK-83]`
- `overlap`: the words of one element lie on the words of another, or under something of it that hides them in the middle of what the two share, by more than 4 px both ways. `area` is how much, in square px. Two elements of which one holds the other never overlap, and words over a picture, a shape or a fill do not. `[DECK-84]`
- `touching`: words of two elements are beside each other on one line and read as one word, with a `gap` in px of less than a quarter of the smaller font size. They are on one line when they share more than half the height of the lower letters. Words that are turned never touch. `[DECK-98]`
- `contrast`: the colours of some words and of what is behind their middle have a contrast ratio of WCAG under `least`: 4.5, or 3 from 44 px. On a gradient, the colour that they stand out from best counts. Over a picture, or under a filter or a blend, nothing can be said and nothing is. `[DECK-85]`
- `small_text`: words are under 24 px as they are drawn, in a drawing that is scaled too. Superscripts and subscripts are not counted. `[DECK-86]`
- `empty`: a text has no words, and no fill, border or picture that would make it decoration. `[DECK-87]`

**A file of a deck.** Whoever may read a deck may have a file of it, with `export` or `download` (section 4.4): a PDF, with its notes or without, the PNG of each slide, or a PowerPoint file, the `format` `pptx` of the type's `exports`. The Store prints or pictures the sheets that the view lays out for `print` (section 4.5), and the view makes the PowerPoint file for `export`. A `part` is a slide.

- A sheet is a slide at the size of the deck, after its last step and with nothing that moves. The slides that are `skipped` have none, unless one is named. `[DECK-91]`
- A PDF has one page for each sheet, of the same size. Its words are text that can be selected and found, in fonts that the file holds. A link works, and one to `#` and the id of a slide goes to its page. `[DECK-92]`
- With `notes`, the notes of a slide follow it, on as many pages of the same size as they take. `[DECK-93]`
- A video is its poster, or its first picture when it has none. `[DECK-94]`
- `losses` names the slides that were left out, that have notes the file lacks, a video, another page, steps or a transition, and in a PNG those with links. `[DECK-95]`
- In a ZIP the pictures are named by their place in it, `001.png` and on. `[DECK-96]`
- A PowerPoint file has a slide for each slide of the deck, hidden where it is skipped, or only the slide that `part` names. Each text is a text box that can be changed, in the place and size that the view draws it. `losses` names what it does not carry, by slide. `[DECK-108]`
- A deck with no slide — or, for a PDF or PNG, no slide to show — has no file: `InvalidParams`. A slide that is not there returns `NotFound`, which names those there are. `[DECK-97]`

## 7. Reliability

A client must be able to assume that the network fails, that requests arrive twice, and that notifications arrive late, out of order or not at all.

### 7.1 Idempotency

- Every request that changes anything carries an `opId`. `[REL-1]`
- However many times and however close together a Store receives an `opId`, it applies the request once and answers every copy with the same result. `[REL-2]`
- An `opId` reused with different params returns `InvalidParams`. `[REL-3]`
- A Store remembers an `opId` for at least `opRetentionSeconds`. `[REL-4]`
- An `opId` belongs to its caller and to the page or type its request names. The same value from another caller, or for another page or type, is a different `opId`. All anonymous viewers of a page are one caller. `[REL-29]`
- The checks of section 2.1 come before a repeated `opId` is recognised: a repeat after the page was deleted, or after access was lost, returns `NotFound` or `Forbidden`. A repeat with the same params then gets its first result, before the limits. An `opId` reused with different params is decided after the limits, as section 2.1 orders it. `[REL-30]`
- A Store remembers only requests that succeeded. `[REL-31]`
- A client MUST NOT send an `opId` it first sent more than `opRetentionSeconds` ago. It reports that request as failed with an unknown outcome. `[REL-5]`

### 7.2 Durability

- A Store answers a changing request with success only after the change is durable. `[REL-6]`
- A changing request and the record of its `opId` are saved together, completely or not at all, including across a crash. `[REL-7]`
- A request the Store answered with an error other than `Unavailable` changed nothing. `[REL-8]`

### 7.3 Timeouts and retries

These rules bind a view. An agent is told to repeat a failed call with the same `opId` (STORE-8).

- A view gives up on a request after `requestTimeoutMs` and treats it as a retryable failure with an unknown outcome. `[REL-9]`
- A view retries only a timeout or an error with `retryable: true`, and always with the same `opId`. `[REL-10]`
- Only the view that originated a request retries it. A host MUST NOT retry a view's request on its behalf. `[REL-11]`
- The wait before retry `n` (from 0) is `retryAfterMs`, or 0 without one, plus a random time between 0 and `250 × 2ⁿ` milliseconds. `[REL-12]`
- A view stops after 6 attempts and reports the last error to the page. `[REL-13]`

### 7.4 Staying in sync

- A view that lists documents and then follows commits starts from the smallest `seq` any of its `list` responses returned. `[REL-14]`
- A view that follows commits calls `commits` after it lists, and shows state as current only while its last call succeeded. It calls again at most `syncIntervalMs` after a call that failed. When `liveChanges` is not `true`, it does so after every call: no host tells it of a commit. `[REL-15]`
- On `ResyncRequired`, a view discards its copy and lists again. Its copy of a live document becomes the state it then gets, with the updates it has not saved. `[REL-16]`
- A host passes a new page version or a deleted page to its open views by reloading or closing them. A view never carries a `seq` from one page to another. `[REL-17]`

### 7.5 Unsent commits

- A view sends its commits one at a time, in the order the page made them. `[REL-18]`
- A commit that exhausts its attempts stays first in line. The view tries it again at the next `syncIntervalMs`. `[REL-19]`
- When a commit returns an error that is not retryable, the view reports that commit and every commit behind it to the page as failed, and removes them. None is dropped silently and none is sent. `[REL-20]`
- A view tells the page whether it has unsent commits, and whether one of them got no answer: from an attempt that timed out or returned `Unavailable`, until a commit is answered otherwise. An editor then says that it is offline and that what was typed is kept and not saved. Unsent commits do not survive a reload. `[REL-21]`
- A commit the view may no longer send (section 7.1) is reported as one whose error is not retryable is: as failed, with every commit behind it. `[REL-34]`

### 7.6 Overload and liveness

- A Store that limits request rates MUST answer with `RateLimited` and a `retryAfterMs`. `[REL-22]`
- A host that gets no answer to an MCP Apps `ping` within `requestTimeoutMs` MUST tell the viewer the page stopped responding and offer to reload it. The rest of the host keeps working. `[REL-23]`
- A host pings an initialized view at least once every `2 × requestTimeoutMs`. `[REL-33]`

### 7.7 Logging

A Store and a host emit one log record for every request they handle, except one that succeeds and carries presence alone: a `presence_set`, and a held `pages_heads` that ended because of `others`. `[REL-24]` A host that is one deployment with its Store need emit no record of its own for a request it passes to the Store.

```ts
interface LogRecord {
  at: string;
  requestId: string;
  opId?: string;
  pageId?: string;
  scope?: Scope;
  seq?: number;
  actor: Actor;
  method: string;
  outcome: "ok" | "error";
  error?: string;
  cause?: string;
  durationMs: number;
}
```

- A host chooses the `requestId` of a view request and passes it to the Store, so both records and the `ErrorData` share it. The Store chooses the `requestId` of a tool call. `[REL-25]`
- `seq` is the commit a request created or, for a repeat, got back. `[REL-26]`
- `Internal` errors carry a `cause`. `[REL-27]`
- No field of a log record, `cause` included, contains document data, file contents, HTML or credentials. `[REL-28]`
- A log record that cannot be written is lost and does not change the answer to its request. `[REL-32]`

## 8. Security

The sandbox, origin and CSP requirements of MCP Apps apply in full. In addition:

- A host MUST serve each page from an origin shared with no other page. `[SEC-1]`
- A host MUST derive the page of a view request from the sending iframe window, never from message content. `[SEC-2]`
- A host MUST NOT give a view any credential of the viewer or of the Store. `[SEC-3]` An address that lets a view's document load and grants nothing else is not a credential.
- A Store MUST enforce section 5.1 on every tool call and every view request. `[SEC-4]`
- `viewer` scope documents MUST NOT be readable by any other viewer or by agents. `[SEC-5]`
- A type's `html` is as untrusted as any page's and runs under the same sandbox. `[SEC-6]`
- A host MUST refuse a request made for a viewer unless it comes from the host's own origin. `[SEC-7]`
- A host opens a link for a view only when the viewer has just clicked or typed, and at most one each time they do. Otherwise it shows the whole address outside the view, for the viewer to open or dismiss, and the view cannot change what is shown. `[SEC-8]`
- A host opens a link in a new browsing context, with no opener and no referrer. `[SEC-9]`
- A host MUST NOT let a view's document load outside its sandbox, such as in a tab of its own. `[SEC-10]`

## 9. Versioning

`version` is `major.minor`. Later versions under this identifier only add optional fields, methods or features. A breaking change uses a new extension identifier, as SEP-2133 requires. The identifier is final at 1.0 (section 10).

A receiver MUST ignore fields it does not know, except in the input of a tool (STORE-9). Such fields are not part of the params a Store compares for a repeated `opId`. `[VER-1]`

## 10. Open questions

1. **Vendor prefix.** SEP-2133 asks for a reversed domain the project controls. `io.github.agentpages` satisfies that through the project's GitHub organization. A project domain could replace it before 1.0.
2. **Host to Store interface.** In 0.1 a host and its Store are one deployment. A wire interface that lets a host from one vendor use a Store from another is not specified.
3. **Inline rendering in third-party hosts.** MCP Apps has no mechanism for a tool result to select a per-page `ui://` resource.
4. **Comment delivery.** Agents poll `comments_list`. Push delivery depends on the harness and is not specified.
5. **Models.** What a live document holds is the business of its model. `prose` is the only one specified.
6. **Large files.** A file travels in one request. Resumable upload is not specified.
7. **Looking before publishing.** An agent must publish a version before it can render it, so viewers can briefly see a broken one. Rendering unpublished content is not specified.
8. **Deleted documents.** A revision counter outlives its document, so a Store keeps a small record of every document ever deleted.
9. **History of typed pages.** A live document can be restored. Restoring a whole page to an earlier point is not specified.
10. **Quotas.** 0.1 sets no limit on how many files, documents or threads a page holds. A Store's rate limit (section 7.6) is the only control.
11. **Large tool results.** `types_get` returns the editor's HTML twice (STORE-2). Letting a caller leave `content` out is not specified.
