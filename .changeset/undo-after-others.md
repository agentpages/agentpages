---
"@agentpages/doc": patch
---

Undo works on a block that came back by undo and that others removed since. The copy of an editor keeps what was deleted, because Yjs collects items that an undo step still leads to.
