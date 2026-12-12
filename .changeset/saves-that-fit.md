---
"@agentpages/doc": minor
"@agentpages/prose": minor
---

A change of a table that is larger than the Store takes at once is saved row by row, with a whole table after every save, and one undo takes all of it back. Before, the Store refused it and the editor became read only. A row that is too large by itself is not written, and the person is told.
