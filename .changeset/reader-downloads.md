---
"@agentpages/protocol": minor
"@agentpages/server": minor
"@agentpages/client": minor
"@agentpages/doc": minor
"@agentpages/prose": minor
"@agentpages/renderer": minor
"agentpages": minor
---

Whoever can read a page can save a copy of it, in the formats of its type and as PDF. `agentpages/pages/download`, `files.download` in the client, answers with the file that `pages/export` would save and changes nothing. `pages/export` names the `part` of the page to export, which was `tab`, and so does the `print` of a `RenderJob`. `agentpages/view/export` and the limit `exportTimeoutMs` are gone: the Store makes every file.

Renders, exports as PDF and downloads wait in one queue of the Store, in which a page has one download at a time and downloads leave the last places to the others. So `Renderer.render` takes the job, and a renderer answers `busy` no more. A file names a person as the viewer who asks sees them. A Word file has the times of when its text last changed, which `DocExporting.at` says, so the same page gives the same bytes. A long document is printed as Markdown many times faster, unless most of its lines have signs to escape.
