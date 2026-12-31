# @agentpages/slides

The type of slides of the [agentpages protocol](../../spec/agentpages.md), and the view that shows a deck. Its model is [@agentpages/deck](../deck/README.md).

## The type

```ts
import { slidesType } from "@agentpages/slides";

const { typeId, title, description, guides, collections, exports, content } = slidesType(html);
```

`slidesType(html)` is the input of `types_publish` without its `opId` and `baseVersion`. Section 6.3 of the spec says what its collections hold. The view reads the words of each element as a live document of its own.

## The view

```ts
await mountSlidesView(element, ports);
```

`mountSlidesView` connects through the [client](../client/README.md) and shows the deck: the strip, the stage and the show. Who may write the page changes the deck there; all others read it. The build puts it, with [view.css](browser/view.css), into the one file `@agentpages/slides/view.html`, the `html` of `slidesType`.

- **Drawing.** Each slide has a shadow root of its own at the size of the deck, which CSS scales, so no style gets in or out and the words break the same at every size. The theme becomes the style sheet that `themeCss` writes; the rest are properties of the elements. What goes by the layout, lines and charts, is drawn once there is one, and again when a picture arrives or the room changes.
- **What does not change stays.** A slide is drawn again only when it, its words or the theme changed. A picture or a video stays the same element, so it does not blink or start over.
- **Following.** One log has every document of the deck, so a commit over several slides is one change on the screen. The list brings the state of each live document. The first slide is read by itself at the same time, and shows as soon as it is there.
- **Changing it.** [edit](src/edit) is made only for who may write. A drag shows the looks that it would write on the drawn elements themselves, and writes the same on letting go, so nothing jumps. Every change is a list of the ops of `@agentpages/deck`, the ones an agent has, and one commit over all documents that it changes. [live](src/live) keeps the copy that they are done to, and one undo over all of them.
- **What others write meanwhile.** It is drawn at once. A drag then begins anew on the slide as it is, from where the pointer is.
- **Boxes and points.** The gestures, snapping, resizing and outlines are those of [@agentpages/parts](../parts/README.md), which a whiteboard has too.
- **Checking.** When its host asks with `agentpages/view/inspect`, the view draws each slide that is named alone over the screen, with the same code, and measures what it drew. Section 6.6 of the spec says what is a fault and what is not; each fault is one check of [rules](src/check/rules.ts), which work on what [read](src/check/read.ts) found on the slide. Colours behind words come from what the browser says it painted there, so a check needs no picture.
- **Downloads.** Whoever may read a deck downloads it from the bar as a PDF, a PDF with notes, a ZIP of PNGs or PowerPoint ([downloads.ts](src/view/downloads.ts)), through `files.download`. The Store has the view make the PowerPoint file in the renderer ([exporter.ts](src/export/exporter.ts)).
- **Printing.** When its host asks with `agentpages/view/print`, [print](src/print) lays the slides out under each other, with the same code and nothing else on the page. They stand there until the page is closed. A file is made of an archive of that page, which keeps of a slide's shadow root no style sheet but that of a drawing, and no address of a blob. So each sheet has its styles in a drawing too, and its pictures in itself.
- **Shadows in a PDF.** Programs that draw a PDF with macOS, such as Preview, get two things wrong in what Chromium writes: a soft mask, which is a blurred shadow, a gradient that fades or words filled by a gradient, and any gradient inside an element with an opacity or a blend. So [soft.ts](src/print/soft.ts) has these printed as pictures, under words that stay text. A gradient that fades over one colour is written in plain colours instead. A background of more than one fill behind a whole slide is a JPEG ([flat.ts](src/print/flat.ts)), of about 0.7 MB. Two limits are left: macOS draws an element with `mix-blend-mode` as if it had none, and a picture can show a hairline at its edge. No other program was tried.
- **Keys.** Arrows, Page Up, Page Down, Home and End go through the deck. F or ⌘-Enter starts a show. In a show, Space, Enter and a click go on, Backspace goes back, and F or Escape leaves. On the stage Tab, Enter and Escape walk through the elements, arrows move what is selected, and ⌘ with Z, D, G, A, [ or ] does what it does elsewhere.
- **Colours.** Those of the interface are the variables at the top of [view.css](browser/view.css).

## PowerPoint

```ts
import { pptxOf, type PptxDeck } from "@agentpages/slides";

declare const deck: PptxDeck;
const { bytes, notices } = await pptxOf(deck);
```

In a browser, pass the canvas, theme, ordered slide references and a `slide(one)` that gives the slide, its contents and its notes. Supply `files.get` for pictures and video posters. Keep the snapshot stable until the export finishes.

[Export](src/export) draws one slide at a time with the viewer, waits for fonts and pictures, and sends its measurements to the [PowerPoint writer](../pptx/README.md). Unequal borders become editable lines. Drawings become PNGs. A frame shows the same label as in the viewer. Check the notices for omitted elements, still pictures and effects that PowerPoint could not keep.

Each text element stays in one editable box. A list item is a paragraph. A hard break stays a break, and words can wrap again after an edit. The first line sets the top inset. A gap of about one space between runs becomes a regular space. Other inline gaps use character spacing on the preceding letter.

A slightly wider font on the presenting computer can push the last word of a single line onto a second line. Export gives a single-line text box up to 2% more width within the slide. It keeps the aligned edge fixed, or shares the extra width equally on both sides of centred text. Multiline text keeps its measured width.
