---
"@agentpages/protocol": minor
"@agentpages/server": minor
"@agentpages/client": minor
"@agentpages/doc": minor
"agentpages": minor
---

Whoever can read a page can save a copy of it, in the formats of its type and as PDF. `agentpages/pages/download`, `files.download` in the client, answers with the file that `pages/export` would save and changes nothing. `pages/export` names the `part` of the page to export, which was `tab`, and so does the `print` of a `RenderJob`. `agentpages/view/export` and the limit `exportTimeoutMs` are gone: the Store makes every file.
