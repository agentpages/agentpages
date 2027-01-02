# @agentpages/renderer

## 0.1.0

### Minor Changes

- 85802cf: A PDF of a deck, with its notes or without, and a ZIP of the PNG of each slide. `export` and `download` with the `format` `pdf` print the slides that the view lays out, a page for each slide, with real text and links that work, and say what the file does not show. `notes: true` adds what is written beside each slide; the `format` `png` pictures each slide. A Store has `export` and `download` wherever it has files and state, so whoever may read a deck can download it from its view.
  
  A host asks a view with `agentpages/view/print` to lay its page out. `connect` takes the function that answers it, and `Mounted` has `print`. `ViewPrintParams` has `as`, `pdf` or `png`. The `print` of a `RenderJob` is `page` or a `SheetsFile`, and a `Picture` has the `printout`. `reasonOf` and `saveDownload` of the client say why a call failed and give a downloaded file to the person. The document that frames the page of a render has the global `printPage`.
- 30daffb: A deck as a PowerPoint file, for an agent with `pages_export` and for whoever reads it from its view. The type `slides` declares the format `pptx` in its `exports`, and the Store has the view make it in the renderer with the new `agentpages/view/export`. `ViewHandlers` and `Mounted` have `export`, a `RenderJob` has `export`, a `Picture` has the `losses` of the file the view made, and the document that frames the page of a render has the global `exportPage`. `pptxOf` takes the slides with what each holds, and `slide` gets the slide, not its id.
- de64780: `pages_export` makes a PDF of a page, or of a tab of a document, in a Store with a renderer, and the document's menu downloads one. A `RenderJob` may carry `print`, and `Picture.png` is now `data`. A paragraph of thousands of words can be read.
- 4dd400d: Visuals in documents. Code in `chart`, `svg`, `csv`, `latex`, `mermaid` and `markdown` is drawn; a picture is `![alt](file:<id> "caption")`, with `alt`, `caption`, `width` and `align` set by `set`. The Store refuses an agent's visual that would not be drawn (`visual_invalid`). The editor highlights code, draws charts and drawings, lets a person reword a drawing's labels and paste, drop, size and caption pictures, and loads KaTeX, Mermaid or marked from one origin, pinned by hash, only when a document needs one. Whoever hosts documents names that origin with `docType(html, { scriptsOrigin })`; `open` rejects a type whose sources its policy would leave out.
  
  Pages in documents: `::page{url="…"}` shows another page in its own sandboxed frame, opened by the reader as themselves. An agent writes `::page{id=…}` for a page it owns, which the Store writes as its link (`page_none` otherwise). Hosts given `open` advertise `frames`; the client has `frames.open`; a page lets the frame origin it is opened `within` frame it.
  
  `pages_render` takes `block: { id, crop? }` and shows one block alone, as large as fits in `viewport`: a picture, a part of it, or one visual. A `Renderer` gets `block` in its job, says the `size` of its picture, and answers `no-block` when the page shows none. A render opens the pages that its page shows in frames when their link is shared. A person zooms a picture to its own size.
- f7a5591: The first script of a page finds the size of its window. It could be 0 by 0, and a chart that measured it at once was wrong. A frame now opens at `/frame#{ticket}`, where it waits until the browser knows its size, and then goes to the view. A render waits for the view, past a document marked with `OPENING_MARK`.
- 1d05fcd: Add the layout report. `pages_render` takes `part`, the id of a slide: the picture is of that slide alone, and `diagnostics` has a `LayoutFinding` for each thing that looks wrong on it, with the elements and their boxes. Words less than 16 px from an edge are found too, as `near_edge`. The answer to a `deck_edit` has the same in words as `layout`, for the slides that the edit changed. It is absent when nothing looks wrong, and says so in a line when nobody could look.
  
  `Follower.reset` gets the `seq` of what it is given. `DeckEdited` names its `slides`.
  
  A host asks a view with `agentpages/view/inspect`. `connect` takes the function that answers it, and `Mounted` has `inspect`. `RenderJob.inspect` lists the parts to check. `Picture.inspection` holds the result. The document that frames the page of a render has the global `inspectPage`. A handler of a peer gets the `id` of a request.
- de64780: Whoever can read a page can save a copy of it, in the formats of its type and as PDF. `agentpages/pages/download`, `files.download` in the client, answers with the file that `pages/export` would save and changes nothing. `agentpages/view/export` and the limit `exportTimeoutMs` are gone: the Store makes every file.
  
  Renders, exports as PDF and downloads wait in one queue of the Store, in which a page has one download at a time and downloads leave the last places to the others. So `Renderer.render` takes the job, and a renderer answers `busy` no more. A file names a person as the viewer who asks sees them. A Word file has the times of when its text last changed, which `DocExporting.at` says, so the same page gives the same bytes. A long document is printed as Markdown many times faster, unless most of its lines have signs to escape.
- eadeaab: On macOS the limit of 2 GB on the memory of a render also counts the memory that the system has compressed. A page could go far past it before.
- d293a76: Add `createRenderer` and `startChromium`: the `Renderer` of a Store, which takes each picture in a process and a Chromium of its own. A page reaches public addresses and the deployment through `startProxy`, and nothing else.
- 36890c6: Anyone can host a server with parts of their own. `open` takes `key`, `authenticator`, `capability` and `limiter` in place of `secrets`, and `CAPABILITY`, `readAssets` and `agentpages/assets/*` are exported. `--origin` names the address of a proxy with TLS in front of the command, and an origin without TLS is refused unless it is `localhost`. A request for another host is told what to change. A browser signs in once more: its session is now made from the token alone. The proxy of a render reaches a deployment at the port of its scheme, and where its name leads.

### Patch Changes

- d293a76: A render reads the version of its page when its turn comes. It is killed when its process and its browser have more than 2 GB of resident memory. The welcome and the log say why a browser does not start.
- 7bd6bfd: A caret does not blink in a render, so two pictures of a page that gives a box the focus are the same.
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
