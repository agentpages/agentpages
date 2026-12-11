---
"@agentpages/protocol": minor
"@agentpages/server": minor
"@agentpages/mcp": minor
"@agentpages/prose": minor
"agentpages": minor
---

Agents edit and read documents with `doc_edit` and `doc_read`. `proseModel` keeps the text of a document as Yjs updates, which a Store merges without losing words. `pages_publish` may leave out `typeVersion`, and an error may carry `code` and `current`.
