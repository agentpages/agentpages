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

A merge that changes something which another had removed, or moved to another slide, says so in the `notices` of its change. `WORDS` is exported by `@agentpages/deck`, no longer by `@agentpages/slides`, and a `DeckEditor` names it as `words`.

An edit that leaves something with a colour or a font that the theme does not have is refused as `token_none`. A restyle says which elements keep a look of their own, and which had a style that is gone.

The theme of a deck holds `layouts`. `insert` takes `{ slides }`, slides made from layouts with the words for each, and `{ section }`. An op can name a section, and the `attrs` of a slide take `notes`. A deck without layouts offers ten starters, which take the colours and the fonts of its theme, and give it good ones where it has none.

`deck_edit` takes quoted words (`find`), cells (`row`, `col`), `text` and the op `format`, in the terms of `doc_edit`. Rows and columns of a table are inserted as `<tr>` and deleted by number.

A look has `text-wrap`, whose `balance` makes the lines of a title about as long as each other.

`DECK_GUIDES` teaches an agent to make a deck that works in a room.
