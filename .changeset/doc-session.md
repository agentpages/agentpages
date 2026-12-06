---
"@agentpages/doc": minor
"@agentpages/protocol": patch
---

Add `createDocSession`: a ProseMirror editor state in step with the blocks of a page while a person types and others write the same page. It merges each block's text and place, keeps the person's unsaved text, cursor and undo history, saves in bounded commits, and sets aside a block the Store refuses so that the others are saved. `@agentpages/protocol` exports `utf8Length`.
