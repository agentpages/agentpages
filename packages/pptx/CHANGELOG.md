# @agentpages/pptx

## 0.1.0

### Minor Changes

- 30daffb: Export a deck from the browser with `pptxOf`, or pass a measured deck to `writePptx` in Node or a browser. Both return an editable PowerPoint file and notices for what did not carry over.
  
  Browser export keeps editable paragraphs, hard breaks, measured line spacing, character spacing, separate border rules and table cell margins.
