# @agentpages/slides

## 0.1.0

### Minor Changes

- 85802cf: A PDF of a deck, with its notes or without, and a ZIP of the PNG of each slide. `export` and `download` with the `format` `pdf` print the slides that the view lays out, a page for each slide, with real text and links that work, and say what the file does not show. `notes: true` adds what is written beside each slide; the `format` `png` pictures each slide. A Store has `export` and `download` wherever it has files and state, so whoever may read a deck can download it from its view.
  
  A host asks a view with `agentpages/view/print` to lay its page out. `connect` takes the function that answers it, and `Mounted` has `print`. `ViewPrintParams` has `as`, `pdf` or `png`. The `print` of a `RenderJob` is `page` or a `SheetsFile`, and a `Picture` has the `printout`. `reasonOf` and `saveDownload` of the client say why a call failed and give a downloaded file to the person. The document that frames the page of a render has the global `printPage`.
- 30daffb: A deck as a PowerPoint file, for an agent with `pages_export` and for whoever reads it from its view. The type `slides` declares the format `pptx` in its `exports`, and the Store has the view make it in the renderer with the new `agentpages/view/export`. `ViewHandlers` and `Mounted` have `export`, a `RenderJob` has `export`, a `Picture` has the `losses` of the file the view made, and the document that frames the page of a render has the global `exportPage`. `pptxOf` takes the slides with what each holds, and `slide` gets the slide, not its id.
- 0a5eb9c: Agents edit and read decks with `deck_edit` and `deck_read`: slides and elements as HTML, many ops over many slides in one commit. A Store that has the models `deck` and `slide` takes a `DeckEditor` as the port `decks`, which `createDeckEditor` makes. `ToolInfo` names its `models` in place of one `model`.
  
  An edit that leaves something with a colour or a font that the theme does not have is refused as `token_none`. A restyle says which elements keep a look of their own, and which had a style that is gone.
  
  The theme of a deck holds `layouts`. `insert` takes `{ slides }`, slides made from layouts with the words for each, and `{ section }`. An op can name a section, and the `attrs` of a slide take `notes`.
  
  `deck_edit` takes quoted words (`find`), cells (`row`, `col`), `text` and the op `format`, in the terms of `doc_edit`. Rows and columns of a table are inserted as `<tr>` and deleted by number.
  
  `DECK_GUIDES` teaches an agent to make a deck that works in a room.
- 1d05fcd: Add the layout report. `pages_render` takes `part`, the id of a slide: the picture is of that slide alone, and `diagnostics` has a `LayoutFinding` for each thing that looks wrong on it, with the elements and their boxes. Words less than 16 px from an edge are found too, as `near_edge`. The answer to a `deck_edit` has the same in words as `layout`, for the slides that the edit changed. It is absent when nothing looks wrong, and says so in a line when nobody could look.
  
  `Follower.reset` gets the `seq` of what it is given. `DeckEdited` names its `slides`.
  
  A host asks a view with `agentpages/view/inspect`. `connect` takes the function that answers it, and `Mounted` has `inspect`. `RenderJob.inspect` lists the parts to check. `Picture.inspection` holds the result. The document that frames the page of a render has the global `inspectPage`. A handler of a peer gets the `id` of a request.
- 30daffb: Export a deck from the browser with `pptxOf`, or pass a measured deck to `writePptx` in Node or a browser. Both return an editable PowerPoint file and notices for what did not carry over.
  
  Browser export keeps editable paragraphs, hard breaks, measured line spacing, character spacing, separate border rules and table cell margins.
- 0a5eb9c: People change slides: who may write a deck selects, drags, resizes, turns, groups, orders, copies and deletes what is on a slide, with guides and undo, and adds, moves, duplicates, skips and deletes slides in the strip.
  
  `@agentpages/deck` exports `thingOf`, `thingsFrom`, `propertiesOf`, `freeId`, `lookOfSlide`, `undoDeck`, `undoSlide` and `INHERITED` for an editor.
  
  What an element holds is a document of its own in `words`, and so are the notes of a slide, so two people who add to one slide at once both keep all that they added. `@agentpages/deck` exports `idsEver` and `wordsOn`. The `agentpages` command takes 2000 ops in a commit.
- 0a5eb9c: Add the type of slides and its view: a deck is drawn from its live documents, in a strip and on a stage, with a full-screen show.
  
  A view may ask for `fullscreen` in its `permissions`. `readSlide` and `readDeck` replace the `read` of a document of `@agentpages/deck`.
- 0a5eb9c: A list of live documents can bring their states, so a view of many opens without a request for each. A deck shows its first slide before the rest is there.
- 0a5eb9c: The words of slides are live text: people and agents who write in one element at once keep all that they wrote. What a run, an item or a cell looks like is in the text too, and documents refuse it.

### Patch Changes

- 0a5eb9c: Undoing a large insert keeps earlier edits even after another insert and undo. Dragging an element back to its starting point keeps redo available.
  
  Inline HTML cannot add list items or table cells. Editing one text on a slide leaves the stored words of other elements alone.
- Updated dependencies [13f2b5f]
- Updated dependencies [d486130]
- Updated dependencies [1a992e7]
- Updated dependencies [e678b1d]
- Updated dependencies [7bf476b]
- Updated dependencies [c6b0820]
- Updated dependencies [47df6d8]
- Updated dependencies [6f06509]
- Updated dependencies [d486130]
- Updated dependencies [85802cf]
- Updated dependencies [1567bab]
- Updated dependencies [0a5eb9c]
- Updated dependencies [0a5eb9c]
- Updated dependencies [30daffb]
- Updated dependencies [ddf0a7c]
- Updated dependencies [0a5eb9c]
- Updated dependencies [de64780]
- Updated dependencies [de64780]
- Updated dependencies [72d1db0]
- Updated dependencies [d486130]
- Updated dependencies [de64780]
- Updated dependencies [7d78be1]
- Updated dependencies [4dd400d]
- Updated dependencies [7d78be1]
- Updated dependencies [7d78be1]
- Updated dependencies [7d78be1]
- Updated dependencies [cea05c3]
- Updated dependencies [cfcef83]
- Updated dependencies [93cc8d1]
- Updated dependencies [de64780]
- Updated dependencies [d486130]
- Updated dependencies [d486130]
- Updated dependencies [20dd03e]
- Updated dependencies [1d05fcd]
- Updated dependencies [d486130]
- Updated dependencies [7d78be1]
- Updated dependencies [7d78be1]
- Updated dependencies [1bc7d10]
- Updated dependencies [7d78be1]
- Updated dependencies [f50e48d]
- Updated dependencies [0a5eb9c]
- Updated dependencies [cea05c3]
- Updated dependencies [eaab7eb]
- Updated dependencies [30daffb]
- Updated dependencies [66c96e0]
- Updated dependencies [7d78be1]
- Updated dependencies [280557b]
- Updated dependencies [de64780]
- Updated dependencies [cea05c3]
- Updated dependencies [d293a76]
- Updated dependencies [20dd03e]
- Updated dependencies [d486130]
- Updated dependencies [d486130]
- Updated dependencies [0a5eb9c]
- Updated dependencies [0a5eb9c]
- Updated dependencies [7d78be1]
- Updated dependencies [0a5eb9c]
- Updated dependencies [465ef2f]
- Updated dependencies [3ab82cc]
- Updated dependencies [52c971a]
- Updated dependencies [7d78be1]
- Updated dependencies [0a5eb9c]
- Updated dependencies [7d78be1]
- Updated dependencies [f50e48d]
- Updated dependencies [e678b1d]
- Updated dependencies [20dd03e]
- Updated dependencies [0a5eb9c]
  - @agentpages/protocol@0.1.0
  - @agentpages/prose@0.1.0
  - @agentpages/parts@0.1.0
  - @agentpages/client@0.1.0
  - @agentpages/deck@0.1.0
  - @agentpages/pptx@0.1.0
