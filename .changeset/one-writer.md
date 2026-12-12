---
"@agentpages/prose": minor
"@agentpages/doc": minor
---

The editor and the Store write what changed through one writer, `stepWritten` and the writes of `@agentpages/prose`. A step is written from the positions it replaced, so what it left alone stays what it was to Yjs. Letters are grapheme clusters, so two emoji that share a half are never mixed. A change larger than `maxUpdateBytes` is written as several.

A merge checks only what its update touched, so a letter costs no more in a long document, and it refuses a marker that no block has. A block whose `id` a person deletes gets another one.

`@agentpages/prose` exports `LOOSE`, `differenceOf` and `stepWritten`. `docOf`, `markerAt`, `setAttrs`, `attributesOf` and `entriesOf` are no longer exported.
