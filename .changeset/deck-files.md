---
"@agentpages/client": minor
"@agentpages/host": minor
"@agentpages/parts": minor
"@agentpages/protocol": minor
"@agentpages/renderer": minor
"@agentpages/server": minor
"@agentpages/shell": minor
"@agentpages/slides": minor
"agentpages": minor
---

A PDF of a deck. `export` and `download` with the `format` `pdf` print the slides that the view lays out, a page for each slide, with real text and links that work, and say what the file does not show.

A host asks a view with `agentpages/view/print` to lay its page out. `connect` takes the function that answers it, and `Mounted` has `print`. The `print` of a `RenderJob` is `page` or `view`, and a `Picture` has the `printout`. The document that frames the page of a render has the global `printPage`.
