---
"@agentpages/client": minor
"@agentpages/host": patch
"@agentpages/protocol": minor
---

Add the page's side of the bridge. `connect(ports)` runs the `ui/initialize` handshake and gives a `Client` with `state`, `identity` and `files`, each present exactly when the host advertises it. Every call resolves with an `Outcome` and never rejects: answers are checked against the protocol's schemas, and a timeout or a retryable error is retried up to 6 times with the same `opId`.

`state.commit` sends commits one at a time in order. A commit that runs out of attempts stays first and is tried again every `syncIntervalMs`; one that fails for good, or whose `opId` is older than `opRetentionSeconds`, is reported with every commit behind it. `state.watchUnsent` says how many are unsent. `state.follow` lists collections and keeps a `Follower` in step with the commit log: each commit once, in `seq` order, gaps fetched with `commits`, and a new list on `ResyncRequired`.

What a `Follower` or a `watchUnsent` listener throws goes to the `report` port and changes nothing the client does next. A cancelled follower sends nothing more. After `ui/resource-teardown` the view answers `{}` and sends nothing more: every call is `not-sent`, and each follower is told once that it is not current.

`browserPorts()` are the ports of a page in an iframe. The cores take ports, so they run without a DOM.

In `@agentpages/protocol`, a handler of a peer can answer `{ result, last: true }`: the peer posts that answer, then closes. `windowPort` and `browserTimers` are the browser ports the client and the host share.
