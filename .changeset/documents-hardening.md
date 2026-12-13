---
"@agentpages/prose": minor
"@agentpages/doc": minor
"@agentpages/protocol": patch
"@agentpages/server": patch
"agentpages": patch
---

Harden live documents. A merge refuses an update that writes as a Store, reaches a clock beyond 2^32, holds content a document has not, or puts an item where its neighbours are not. Blocks are at most 23 deep. A block made of moved letters says where they came from in `split`, and the Store leaves each such letter once. Folded documents are kept, so a keystroke costs what its update holds, and a read of thousands of blocks prints plain blocks directly. A find needs a letter, and deleting all the words of a block needs its guard. A person keeps their letters when the document is deleted, made again or restored. `maxLiveBytes` is 32 MiB.

`DocPorts` has `maxUpdateBytes`. What a person wrote offline is saved in updates of at most that size. A page that is read again keeps its Yjs document, so undo reaches back past it, and a save whose outcome is unknown is always tried again.
