# @agentpages/things

## 0.1.0

### Minor Changes

- e678b1d: Let agents edit and read whiteboards, arrange elements and check their work. A flow follows every line, in whatever order its elements are named, and leaves room for the words of lines, as do rows, columns, grids and what is put beside an element. Elements without a place go in rows about as wide as a screen, beside what is there. Share free ids and board refusal codes through things. A line has a head at its end unless it says otherwise, lines between the same two elements lie beside each other, and `wordRoom` gives the room that words have in an element. `BOARD_GUIDES` teaches an agent what makes a board good.
- 7bf476b: Add `@agentpages/things`, what the live documents that hold things share: ids, kinds, places and typed properties, and how the edits of several people to them merge. `liveThings` takes how a model reads and what it makes of an agent's ask, so a model can have ops and views of its own. Copies of things get ids of their own with `createIds` and `renamedThings`, and `steppedTo` and `reordering` move some in the order that they are painted. `undoIn` undoes what one viewer wrote and leaves what others wrote since.

### Patch Changes

- 1a992e7: The type `whiteboard` teaches agents to draw and change boards, by topic: `drawing` for flow charts, mind maps and notes in columns, `editing` for changes while people work, deletes and reads of what changed. The instructions of the MCP server offer both topics. A refusal of `board_edit` or `board_read` names the topic that teaches it. `MOST_BOARD_TEXT` is the most characters an element says.
- e678b1d: A person makes notes, texts and shapes on a board, types in them, draws lines and arrows that bind to what they end on, selects, moves, resizes, duplicates, orders, groups and deletes, copies and pastes also between boards, with the files of pictures, and takes back their own steps.
- Updated dependencies [13f2b5f]
- Updated dependencies [1a992e7]
- Updated dependencies [7bf476b]
- Updated dependencies [c6b0820]
- Updated dependencies [47df6d8]
- Updated dependencies [85802cf]
- Updated dependencies [30daffb]
- Updated dependencies [0a5eb9c]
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
- Updated dependencies [cea05c3]
- Updated dependencies [d293a76]
- Updated dependencies [20dd03e]
- Updated dependencies [d486130]
- Updated dependencies [0a5eb9c]
- Updated dependencies [0a5eb9c]
- Updated dependencies [465ef2f]
- Updated dependencies [3ab82cc]
- Updated dependencies [52c971a]
- Updated dependencies [7d78be1]
- Updated dependencies [f50e48d]
- Updated dependencies [20dd03e]
- Updated dependencies [0a5eb9c]
  - @agentpages/protocol@0.1.0
