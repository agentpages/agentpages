---
"@agentpages/prose": minor
"@agentpages/doc": patch
---

A move larger than the Store takes at once, and its undo and redo, never leave a letter out of the document between two saves, also when the connection drops there and others go on writing. A block that is too large to move is not moved, and the person is told.

`tooLargeOf` takes the place of `canWrite`, and says whether a block or a row is too large. `sayRedone` takes the changes that the same undo takes back next, and the most bytes of one change. `undoneNow` says what an undo is to take back once others have moved what it wrote.

An undo of typing takes the words out wherever someone else has moved their block, and an undo of a move leaves a block where someone else has put it since.
