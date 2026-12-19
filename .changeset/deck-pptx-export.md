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

A deck as a PowerPoint file, for an agent with `pages_export` and for whoever reads it from its view. The type `slides` declares the format `pptx` in its `exports`, and the Store has the view make it in the renderer with the new `agentpages/view/export`. `ViewHandlers` and `Mounted` have `export`, a `RenderJob` has `export`, a `Picture` has the `losses` of the file the view made, and the document that frames the page of a render has the global `exportPage`. `pptxOf` takes the slides with what each holds, and `slide` gets the slide, not its id.
