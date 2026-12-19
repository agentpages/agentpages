---
"@agentpages/client": minor
"@agentpages/deck": minor
"@agentpages/host": minor
"@agentpages/parts": minor
"@agentpages/protocol": minor
"@agentpages/renderer": minor
"@agentpages/server": minor
"@agentpages/shell": minor
"@agentpages/slides": minor
"agentpages": minor
---

Add the layout report. `pages_render` takes `part`, the id of a slide: the picture is of that slide alone, and `diagnostics` has a `LayoutFinding` for each thing that looks wrong on it, with the elements and their boxes. Words less than 16 px from an edge are found too, as `near_edge`. The answer to a `deck_edit` has the same in words as `layout`, for the slides that the edit changed. It is absent when nothing looks wrong, and says so in a line when nobody could look.

`Follower.reset` gets the `seq` of what it is given. `DeckEdited` names its `slides`.

A host asks a view with `agentpages/view/inspect`. `connect` takes the function that answers it, and `Mounted` has `inspect`. `RenderJob.inspect` lists the parts to check. `Picture.inspection` holds the result. The document that frames the page of a render has the global `inspectPage`. A handler of a peer gets the `id` of a request.
