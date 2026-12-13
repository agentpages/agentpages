---
"@agentpages/slides": minor
"@agentpages/deck": minor
"agentpages": minor
---

People change slides: who may write a deck selects, drags, resizes, turns, groups, orders, copies and deletes what is on a slide, with guides and undo, and adds, moves, duplicates, skips and deletes slides in the strip.

`@agentpages/deck` exports `thingOf`, `thingsFrom`, `propertiesOf`, `freeId`, `lookOfSlide`, `undoDeck`, `undoSlide` and `INHERITED` for an editor.

What an element holds is a document of its own in `words`, and so are the notes of a slide, so two people who add to one slide at once both keep all that they added. `@agentpages/deck` exports `idsEver` and `wordsOn`. The `agentpages` command takes 2000 ops in a commit.
