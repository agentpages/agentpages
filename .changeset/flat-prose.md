---
"@agentpages/prose": minor
"@agentpages/doc": minor
"@agentpages/protocol": minor
"@agentpages/server": minor
"@agentpages/client": patch
---

A live `prose` document is one Yjs `Text`, in which a marker ends each block, in place of an `XmlFragment` of elements. A split inserts a marker and a join deletes one, so no letter is copied; `split` and its repairs are gone. Letters that undo, redo or a restore write again are named in a map, `again`, and the Store leaves one of each.

`@agentpages/doc` binds its editor to the text itself, and no longer depends on `@tiptap/y-tiptap` or `y-protocols`.

`LiveChange` has no `state`: a Store measures a state at a checkpoint, or when the bytes it keeps pass `maxLiveBytes`. A delete of a live document is an edit of its one state, so the document keeps its Yjs identity for as long as its page.
