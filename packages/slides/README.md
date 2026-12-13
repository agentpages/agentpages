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
- **Checking.** When its host asks with `agentpages/view/inspect`, the view draws each slide that is named alone over the screen, with the same code, and measures what it drew. Section 6.3 of the spec says what is a fault and what is not; each fault is one check of [rules](src/check/rules.ts), which work on what [read](src/check/read.ts) found on the slide. Colours behind words come from what the browser says it painted there, so a check needs no picture.
- **Printing.** When its host asks with `agentpages/view/print`, [print](src/print) lays the slides out under each other, with the same code and nothing else on the page. They stand there until the page is closed. A file is made of an archive of that page, which keeps of a slide's shadow root no style sheet but that of a drawing, and no address of a blob. So each sheet has its styles in a drawing too, and its pictures in itself.
- **Shadows in a PDF.** Programs that draw a PDF with macOS, such as Preview, get two things wrong in what Chromium writes: a soft mask, which is a blurred shadow, a gradient that fades or words filled by a gradient, and any gradient inside an element with an opacity or a blend. So [soft.ts](src/print/soft.ts) has these printed as pictures, under words that stay text. A gradient that fades over one colour is written in plain colours instead. A background of more than one fill behind a whole slide is a JPEG ([flat.ts](src/print/flat.ts)), of about 0.7 MB. Two limits are left: macOS draws an element with `mix-blend-mode` as if it had none, and a picture can show a hairline at its edge. No other program was tried.
- **Keys.** Arrows, Page Up, Page Down, Home and End go through the deck. F or ⌘-Enter starts a show. In a show, Space, Enter and a click go on, Backspace goes back, and F or Escape leaves.
- **Colours.** Those of the interface are the variables at the top of [view.css](browser/view.css).
