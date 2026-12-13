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

`mountSlidesView` connects through the [client](../client/README.md) and shows the deck: the strip, the stage and the show. A person reads it and cannot change it yet. The build puts it, with [view.css](browser/view.css), into the one file `@agentpages/slides/view.html`, the `html` of `slidesType`.

- **Drawing.** Each slide has a shadow root of its own at the size of the deck, which CSS scales, so no style gets in or out and the words break the same at every size. The theme becomes the style sheet that `themeCss` writes; the rest are properties of the elements. What goes by the layout, lines and charts, is drawn once there is one, and again when a picture arrives or the room changes.
- **What does not change stays.** A slide is drawn again only when it, its words or the theme changed. A picture or a video stays the same element, so it does not blink or start over.
- **Following.** One log has every document of the deck, so a commit over several slides is one change on the screen. A live document is read at the revision that the list names, and what arrives meanwhile waits in its copy.
- **Keys.** Arrows, Page Up, Page Down, Home and End go through the deck. F or ⌘-Enter starts a show. In a show, Space, Enter and a click go on, Backspace goes back, and F or Escape leaves.
- **Colours.** Those of the interface are the variables at the top of [view.css](browser/view.css).

## PowerPoint

```ts
import { pptxOf, type PptxDeck } from "@agentpages/slides";

declare const deck: PptxDeck;
const { bytes, notices } = await pptxOf(deck);
```

In a browser, pass the canvas, theme, ordered slide ids and a `slide(id)` that gives the slide, its contents and its notes. Supply `files.get` for pictures and video posters. Keep the snapshot stable until the export finishes.

[Export](src/export) draws one slide at a time with the viewer, waits for fonts and pictures, and sends its measurements to the [PowerPoint writer](../pptx/README.md). Unequal borders become editable lines. Drawings become PNGs. A frame shows the same label as in the viewer. Check the notices for omitted elements, still pictures and effects that PowerPoint could not keep.

Each text element stays in one editable box. A list item is a paragraph. A hard break stays a break, and words can wrap again after an edit. The first line sets the top inset. A gap of about one space between runs becomes a regular space. Other inline gaps use character spacing on the preceding letter.

A slightly wider font on the presenting computer can push the last word of a single line onto a second line. Export gives a single-line text box up to 2% more width within the slide. It keeps the aligned edge fixed, or shares the extra width equally on both sides of centred text. Multiline text keeps its measured width.
