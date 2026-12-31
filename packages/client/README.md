# @agentpages/client

The page's side of the [agentpages protocol](../../spec/agentpages.md): what a view, a page in a sandboxed iframe, uses to talk to its host. It depends only on [@agentpages/protocol](../protocol/README.md).

## Connect

```ts
import { browserPorts, connect } from "@agentpages/client";

const client = await connect(browserPorts());
const viewer = await client.identity?.get();
```

`connect` runs the `ui/initialize` handshake and rejects when the host does not answer it, within 30 seconds, as one that advertises agentpages, or tears the view down first. `client.capability` is what the host advertises, with `access`: `"read"` or `"write"`, what the viewer may do to the page. `state`, `identity`, `files`, `presence` and `frames` are on the client exactly when the host advertises the feature.

A call resolves with a `CallResult`: `{ ok: true, value }` or `{ ok: false, fault }`. It never rejects. A `Fault` is the host's `failure`, a `timeout`, `expired` for an `opId` too old to send, `not-sent` for a commit behind one that failed, `closed` once the host took the view down, or `malformed` for an answer that is not of the protocol. A request that times out or gets a retryable error is sent again, up to 6 times, as section 7.3 of the spec says. After the host tears the view down, the view sends nothing more: every call is `closed`, and every follower is told once that it is not current.

The client finishes its own work before it calls the page's code: a `Follower` or a `watchUnsent` listener. What that code throws goes to the `report` port and changes nothing the client does next.

## State

```ts
const stop = client.state.follow({ scope: "page", collections: ["tasks"] }, {
  reset: (documents) => replaceAll(documents),
  apply: (commit) => commit.changes.forEach(applyChange),
  current: (current) => showStale(!current),
});

const outcome = await client.state.commit({ scope: "page", ops: [{ op: "put", collection: "tasks", id, data }] });
```

`follow` lists the collections, calls `reset` with every document, then calls `apply` with each commit once, in `seq` order, with only the changes of followed collections the page has not seen. It asks for `commits` after it listed, whenever a commit arrives past a gap, and `syncIntervalMs` after a try that failed, and calls `current` after each try. When the Store does not advertise `liveChanges` it asks every `syncIntervalMs`. On `ResyncRequired` it lists again and calls `reset`. With `states: true` each live document has its `state`. Cancelling stops it at once: it sends nothing more and is told nothing more.

`commit` chooses the `opId` and sends commits one at a time, in order. A commit that runs out of attempts stays first in line and is tried again every `syncIntervalMs`, so its promise can stay pending for a long time: `watchUnsent` tells the page how many commits are unsent, and whether one of them got no answer. A commit that fails for good takes every commit behind it with it, as `not-sent`. The page's own commits reach its followers as the host answers them, with `isOwn`: `apply(commit, isOwn)`.

`live` is one live document (section 4.1 of the spec):

```ts
const live = client.state.live({ collection: "texts", id });
const stop = live.follow({ reset: (state) => replace(state), merge: (update) => apply(update), current: (current) => showStale(!current) });

await live.merge(update);
```

`follow` calls `reset` with the state, or with `null` while there is no document, and `merge` with each update once, in order. `live.merge` queues an update as `commit` queues its ops, and every update queued is a commit of its own: an editor merges those it makes while one is on its way. What the Store saved comes back to the follower, the page's own included, with whatever the model repaired. After a resync `reset` is called again, and the editor rebuilds from that state. `history` lists the revisions, and `at` reads the state one left.

## Threads

`threads.watch` hears which threads on the page's words the host says are open. `compose` and `select` tell the host what the viewer chose (section 4.8 of the spec).

## Files

`files.put` and `files.get` take and give a `Uint8Array`. The client turns it into the `blob` of the wire. `files.export` saves a file that the Store makes of the page, and `files.download` hands it to the caller instead, also for a viewer who may only read. `saveDownload` gives that file to the person under a name, and `reasonOf` says why a call failed.

## Frames

`frames.open(url)` opens another page by its link, as the viewer, and gives where it loads from, its title and access, and a `channel` for the messages of the view in its frame.

## Presence

```ts
const readCursor = ({ x, y }: JsonObject) => (typeof x === "number" && typeof y === "number" ? { x, y } : {});

const here = client.presence?.(readCursor);
const stop = here?.follow((others) => drawCursors(others));

here?.set({});
addEventListener("pointermove", ({ pageX: x, pageY: y }) => here?.set({ x, y }));
document.addEventListener("visibilitychange", () => here?.set({}));
```

`set` shows the other views of the page an object of at most `maxDataBytes`, in place of the one before. Call it as often as it changes: the host sends the newest. A view is present from its first `set`, so call it once at the start, and without a pointer when the page is hidden. `follow` calls back at once and after every change with the others, each with its `key`, the `name` of its viewer or `Guest`, and its `data`.

Any viewer of the page can send any `data`. `client.presence(read)` takes the function that makes a value of your type of it: a view for which it returns `undefined` is left out. Nothing of presence is saved.

## Links

The sandbox of a page lets it open no window. `client.openLink(url)` asks the host to open a web or mail address. Call it when the viewer clicks: a host opens nothing by itself otherwise. It is on the client exactly when the host advertises `openLinks`, and resolves with whether the host took the address.

## Ports

`connect` takes `ClientPorts`: a `Port` to the host, `Timers`, a clock, a random source, a source of `opId`s and `report`, which takes what the page's code threw. `browserPorts()` makes them for a page in an iframe: it posts to `window.parent`, accepts only messages whose source is that window, and reports with the browser's `reportError`. Nothing else in the package touches the DOM, so a test drives a client with ports of its own.

## Not built yet

A view answers `agentpages/view/reveal` with `-32601`.
