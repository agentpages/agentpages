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

Add the layout report. `pages_render` takes `part`, the id of a slide: the picture is of that slide alone, and `diagnostics` has a `LayoutFinding` for each thing that looks wrong on it, with the elements and their boxes. `layoutOf` of `@agentpages/server` gives the findings of some slides without failing or waiting longer than 5 seconds.

A host asks a view with `agentpages/view/inspect`. `connect` takes the function that answers it, and `Mounted` has `inspect`. A `RenderJob` has `parts`, and a `Picture` the `inspection` of them. The document that frames the page of a render has the global `inspectPage`. A handler of a peer gets the `id` of a request.
