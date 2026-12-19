---
"@agentpages/client": minor
"@agentpages/doc": patch
"@agentpages/host": minor
"@agentpages/parts": minor
"@agentpages/protocol": minor
"@agentpages/renderer": minor
"@agentpages/server": minor
"@agentpages/shell": minor
"@agentpages/slides": minor
"agentpages": minor
---

A PDF of a deck, with its notes or without, and a ZIP of the PNG of each slide. `export` and `download` with the `format` `pdf` print the slides that the view lays out, a page for each slide, with real text and links that work, and say what the file does not show. `notes: true` adds what is written beside each slide; the `format` `png` pictures each slide. A Store has `export` and `download` wherever it has files and state, so whoever may read a deck can download it from its view.

A host asks a view with `agentpages/view/print` to lay its page out. `connect` takes the function that answers it, and `Mounted` has `print`. `ViewPrintParams` has `as`, `pdf` or `png`. The `print` of a `RenderJob` is `page` or a `SheetsFile`, and a `Picture` has the `printout`. `reasonOf` and `saveDownload` of the client say why a call failed and give a downloaded file to the person. The document that frames the page of a render has the global `printPage`.
