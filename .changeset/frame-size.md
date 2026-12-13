---
"agentpages": patch
"@agentpages/renderer": minor
---

The first script of a page finds the size of its window. It could be 0 by 0, and a chart that measured it at once was wrong. A frame now opens at `/frame#{ticket}`, where it waits until the browser knows its size, and then goes to the view. A render waits for the view, past a document marked with `OPENING_MARK`.
