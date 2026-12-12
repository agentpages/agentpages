---
"@agentpages/host": minor
"agentpages": patch
---

A host whose `pages_heads` fails for now waits longer after each failure, up to `syncIntervalMs`, and asks as often as before once one succeeds. `HostPorts` takes `random`.
