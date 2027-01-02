# @agentpages/mcp

## 0.1.0

### Minor Changes

- 1a992e7: The type `whiteboard` teaches agents to draw and change boards, by topic: `drawing` for flow charts, mind maps and notes in columns, `editing` for changes while people work, deletes and reads of what changed. The instructions of the MCP server offer both topics. A refusal of `board_edit` or `board_read` names the topic that teaches it. `MOST_BOARD_TEXT` is the most characters an element says.
- 0a5eb9c: Agents edit and read decks with `deck_edit` and `deck_read`: slides and elements as HTML, many ops over many slides in one commit. A Store that has the models `deck` and `slide` takes a `DeckEditor` as the port `decks`, which `createDeckEditor` makes. `ToolInfo` names its `models` in place of one `model`.
  
  An edit that leaves something with a colour or a font that the theme does not have is refused as `token_none`. A restyle says which elements keep a look of their own, and which had a style that is gone.
  
  The theme of a deck holds `layouts`. `insert` takes `{ slides }`, slides made from layouts with the words for each, and `{ section }`. An op can name a section, and the `attrs` of a slide take `notes`.
  
  `deck_edit` takes quoted words (`find`), cells (`row`, `col`), `text` and the op `format`, in the terms of `doc_edit`. Rows and columns of a table are inserted as `<tr>` and deleted by number.
  
  `DECK_GUIDES` teaches an agent to make a deck that works in a room.
- 7d78be1: Agents edit and read documents with `doc_edit` and `doc_read`. `proseModel` keeps the text of a document as Yjs updates, which a Store merges without losing words. `pages_publish` may leave out `typeVersion`, and an error may carry `code` and `current`.
- cea05c3: An agent loads a small core and reads the rest by topic. A type has `guides`, a text for each topic, in place of `instructions`. `TypeInfo` names the `topics`, and the new tool `types_guide` returns the texts an agent asks for. A refusal with a `code` carries the `topic` that teaches the fix.
  
  How to choose ids, repeat a call and read on is said once, in the `instructions` of the MCP server, and no longer in the description of each tool. The input schema of `doc_edit` lists its ops as one object with each field once, whose `op` names the fields that go with each. And no input schema names its dialect, which MCP takes for 2020-12.
- 1bc7d10: Add `createAgentServer(store)` to `@agentpages/mcp`: the MCP server of a Store for one agent, on the official TypeScript SDK, with its tools, the resources of its html versions and its capability under the extension identifier. `@agentpages/protocol` gains `TOOL_DESCRIPTIONS`, the limit `maxRequestBytes`, `pageOfResourceUri`, `PAGE_RESOURCE_URI_TEMPLATE` and `isToolName`, and `toolInputSchema` now returns one object schema for every tool, with no `allOf`, as MCP requires. `Store.tools` is typed as `readonly ToolName[]`. A Store takes no `render` in its capability until it renders, and refuses a `maxRequestBytes` below its html or file limit.
- cea05c3: An agent can put a refused call right from the refusal alone. The input of a tool is closed: a field it does not have, an empty list of ops, a blank text and an id that is not there are refused, where they were ignored before. Each refusal names every problem at once, by its path, with what came, what is allowed and the ids or the text there are now. An unknown tool, a malformed call and a Store that throws are failed tool results, and the text of one is its message in place of JSON.
- d293a76: A Store given a `Renderer` port has `pages_render`: the picture goes to the agent as an MCP image block. A `render` principal reads one page, whatever its access, and changes nothing.
- 20dd03e: Comments on the words of a document and suggestions. Threads gain an anchor, the words that carry them, a count of changes, `to: "agent"` and reactions; `comments_start`, `comments_reopen` and `comments_react` are tools. `doc_edit` takes `suggest`, `detach` and the ops `accept` and `reject`. A host and a view tell each other of threads (section 4.7), and the editor comments, suggests, accepts and rejects. Comments, on words, blocks and cells, and suggestions are spans beside the text, which name their letters by their Yjs ids, so they stay on exactly those. A caret stays where it is when someone marks the words around it.

### Patch Changes

- cea05c3: The description of `pages_render` says how large a window may be in this deployment, and so does the refusal of one that is larger.
- Updated dependencies [13f2b5f]
- Updated dependencies [1a992e7]
- Updated dependencies [7bf476b]
- Updated dependencies [c6b0820]
- Updated dependencies [47df6d8]
- Updated dependencies [85802cf]
- Updated dependencies [30daffb]
- Updated dependencies [0a5eb9c]
- Updated dependencies [6a3c42e]
- Updated dependencies [de64780]
- Updated dependencies [de64780]
- Updated dependencies [72d1db0]
- Updated dependencies [d486130]
- Updated dependencies [de64780]
- Updated dependencies [7d78be1]
- Updated dependencies [4dd400d]
- Updated dependencies [7d78be1]
- Updated dependencies [7d78be1]
- Updated dependencies [cea05c3]
- Updated dependencies [cfcef83]
- Updated dependencies [93cc8d1]
- Updated dependencies [d486130]
- Updated dependencies [1d05fcd]
- Updated dependencies [7d78be1]
- Updated dependencies [7d78be1]
- Updated dependencies [1bc7d10]
- Updated dependencies [f50e48d]
- Updated dependencies [cea05c3]
- Updated dependencies [66c96e0]
- Updated dependencies [280557b]
- Updated dependencies [de64780]
- Updated dependencies [d293a76]
- Updated dependencies [cea05c3]
- Updated dependencies [d293a76]
- Updated dependencies [d293a76]
- Updated dependencies [20dd03e]
- Updated dependencies [d486130]
- Updated dependencies [0a5eb9c]
- Updated dependencies [0a5eb9c]
- Updated dependencies [465ef2f]
- Updated dependencies [d9180db]
- Updated dependencies [3ab82cc]
- Updated dependencies [52c971a]
- Updated dependencies [a0a5d52]
- Updated dependencies [cbb2fc3]
- Updated dependencies [7d78be1]
- Updated dependencies [f50e48d]
- Updated dependencies [20dd03e]
- Updated dependencies [0a5eb9c]
  - @agentpages/protocol@0.1.0
  - @agentpages/server@0.1.0
