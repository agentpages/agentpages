---
"@agentpages/client": minor
"@agentpages/conformance": minor
"@agentpages/host": minor
"@agentpages/protocol": minor
"@agentpages/server": minor
"@agentpages/shell": patch
"agentpages": minor
---

Add the feature `presence`: which views of a page are open now, and what each shows the others, such as a cursor. `client.presence(read)` sets and follows it. The Store keeps it in the new port `Presences`, of which `createMemoryPresences` is the one for a single process, and tells hosts of it with the `pages_heads` it holds. `HostPorts.id` now gives UUIDs, and `Serving` takes a `viewId`.

A Store answers `InvalidParams` to a viewer whose name is empty or longer than 255 characters.

`open` of `agentpages` takes `presences`. Its log has no HTTP record of a request that the Store has the record of.
