# @agentpages/parts

What the views of the types of [agentpages](../../README.md) are made of. It knows no type.

| Folder | Holds |
|---|---|
| [arrange](src/arrange) | The gestures, snapping, resizing, selecting and outlines of boxes and points, drawn with [arrange.css](browser/arrange.css). It knows nothing of what a box is, and `pnpm lint` keeps it so |
| [dom](src/dom) | `make`, `makeNamed` and `makeSvg`, which make elements |
| [files](src/files) | `createPictures`, the files of a page as addresses that an element can show |
| [view](src/view) | `openView`, which connects a view or says that it cannot, and `Status`, which says when a page is late or offline |
| [keys](src/keys) | What keys are called, and arrows that move something |
| [live](src/live) | Why a change was not saved |
| [tools](src/tools) | `Tools`, a row of buttons that each say their keys |
