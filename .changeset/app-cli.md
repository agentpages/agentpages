---
"agentpages": minor
"@agentpages/sqlite": patch
---

Add the command `agentpages`, and `run`, which it calls. It serves a Store kept in a data directory, its MCP server and the shell to this computer. The package no longer exports `SESSION_SCHEME` and `SESSION_STORAGE_KEY`.

`@agentpages/sqlite` loads on a Node without SQLite, and fails there when it opens a file.
