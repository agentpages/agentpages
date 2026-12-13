---
"@agentpages/prose": minor
"@agentpages/doc": patch
---

A move larger than the Store takes at once, and its undo and redo, never leave a letter out of the document between two saves, also when the connection drops there and others go on writing. A block that is too large to move is not moved, and the person is told.

`tooLargeOf` takes the place of `canWrite`, and says whether a block or a row is too large. `sayRedone` takes the other changes of the same undo, and the most bytes of one change.
