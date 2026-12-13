---
"@agentpages/protocol": minor
"@agentpages/deck": minor
"@agentpages/things": minor
"@agentpages/slides": minor
"@agentpages/server": minor
"@agentpages/mcp": minor
"@agentpages/conformance": minor
"agentpages": minor
---

Agents edit and read decks with `deck_edit` and `deck_read`: slides and elements as HTML, many ops over many slides in one commit. A Store that has the models `deck` and `slide` takes a `DeckEditor` as the port `decks`, which `createDeckEditor` makes. `ToolInfo` names its `models` in place of one `model`.

A merge that changes something which another had removed, or moved to another slide, says so in the `notices` of its change. `WORDS` is exported by `@agentpages/deck`, no longer by `@agentpages/slides`, and a `DeckEditor` names it as `words`. It has a document for each element that holds something, and one for the notes of a slide.
