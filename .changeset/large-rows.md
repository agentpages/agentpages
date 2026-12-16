---
"@agentpages/protocol": minor
"@agentpages/server": minor
"@agentpages/conformance": patch
"@agentpages/prose": minor
---

A live model is told the largest update of its Store with each edit: `edit(document, { edit, maxUpdateBytes })`. The document model refuses an edit that makes a row of a table larger than that, with the code `row_too_large`. What a block says beside its text, such as the caption of a picture, is refused with `block_too_large`, and an editor does not write what would not fit.
