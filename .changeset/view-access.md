---
"@agentpages/protocol": minor
"@agentpages/server": minor
"@agentpages/conformance": minor
"@agentpages/host": minor
"@agentpages/client": minor
"@agentpages/doc": minor
"agentpages": minor
---

A view knows from the start whether its viewer may write. `pages_open` answers `viewerAccess`, `mount` takes it as `access`, and a view reads it as `client.capability.access`. The document editor is read-only from the start for a viewer who may only read: `createDocSession` and `mountDocEditor` take `access`.
