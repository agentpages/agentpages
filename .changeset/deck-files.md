---
"@agentpages/client": minor
"@agentpages/host": minor
"@agentpages/protocol": minor
"@agentpages/renderer": minor
"@agentpages/server": minor
"@agentpages/shell": minor
"@agentpages/slides": minor
"agentpages": minor
---

Make files of a deck. `printed` of the server makes a PDF with a page for each slide, the PNG of one slide, or a ZIP with the PNG of each, and says what the file does not show. A PDF has real text, links that work and, when asked for, the notes.

A host asks a view with `agentpages/view/print` to lay its page out. `connect` takes the function that answers it, and `Mounted` has `print`. A `RenderJob` has `print`, and a `Picture` the `printout`. The `png` of a `Picture` is now `data`. The document that frames the page of a render has the global `printPage`.
