# @agentpages/slides

The type of slides of the [agentpages protocol](../../spec/agentpages.md), and the view that shows a deck. Its model is [@agentpages/deck](../deck/README.md).

## The type

```ts
import { slidesType } from "@agentpages/slides";

const { typeId, title, description, instructions, collections, exports, content } = slidesType(html);
```

`slidesType(html)` is the input of `types_publish` without its `opId` and `baseVersion`. Section 6.3 of the spec says what its collections hold. `words` is there until the model of a slide has what its elements hold; only [words](src/words/words.ts) knows of it.

## The view

```ts
await mountSlidesView(element, ports);
```

`mountSlidesView` connects through the [client](../client/README.md) and shows the deck: the strip, the stage and the show. Who may write the page changes the deck there; all others read it. The build puts it, with [view.css](browser/view.css), into the one file `@agentpages/slides/view.html`, the `html` of `slidesType`.

- **Drawing.** Each slide has a shadow root of its own at the size of the deck, which CSS scales, so no style gets in or out and the words break the same at every size. The theme becomes the style sheet that `themeCss` writes; the rest are properties of the elements. What goes by the layout, lines and charts, is drawn once there is one, and again when a picture arrives or the room changes.
- **What does not change stays.** A slide is drawn again only when it, its words or the theme changed. A picture or a video stays the same element, so it does not blink or start over.
- **Following.** One log has every document of the deck, so a commit over several slides is one change on the screen. A live document is read at the revision that the list names, and what arrives meanwhile waits in its copy.
- **Changing it.** [edit](src/edit) is made only for who may write. A drag shows the looks that it would write on the drawn elements themselves, and writes the same on letting go, so nothing jumps. Every change is a list of the ops of `@agentpages/deck`, the ones an agent has, and one commit over all documents that it changes. [live](src/live) keeps the copy that they are done to, and one undo over all of them.
- **What others write meanwhile.** It is drawn at once. A drag then begins anew on the slide as it is, from where the pointer is.
- **Boxes and points.** [arrange](src/arrange) has the gestures, snapping, resizing and outlines. It knows nothing of slides, so that a whiteboard can use it too; `pnpm lint` keeps it so.
- **Keys.** Arrows, Page Up, Page Down, Home and End go through the deck. F or ⌘-Enter starts a show. In a show, Space, Enter and a click go on, Backspace goes back, and F or Escape leaves. On the stage Tab, Enter and Escape walk through the elements, arrows move what is selected, and ⌘ with Z, D, G, A, [ or ] does what it does elsewhere.
- **Colours.** Those of the interface are the variables at the top of [view.css](browser/view.css).
