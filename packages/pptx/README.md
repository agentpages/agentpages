# @agentpages/pptx

Writes a measured [deck](../deck/README.md) as an editable PowerPoint file in a browser or in Node. The caller lays out the slides and supplies the pictures. The writer needs neither a Store nor a DOM.

```ts
import { writePptx, type LaidOutDeck } from "@agentpages/pptx";

declare const deck: LaidOutDeck;
const { bytes, notices } = await writePptx(deck);
```

[LaidOutDeck](src/model/deck.ts) is the input. [The sample](../../tests/support/pptx.ts) shows all the kinds together.

- Give the slides in deck order and the elements of a slide or group in paint order. Each box is in slide pixels before rotation, even in a group. One pixel is 9,525 EMU. Angles run clockwise from the right.
- Use a theme colour by its slot, or give a colour as `#rrggbb` or `#rrggbbaa`. The fonts `+mj-lt` and `+mn-lt` follow the heading and body of the theme. Runs use the body font by default. List depth starts at zero.
- Give run character spacing in pixels, including negative values for tight tracking. Text boxes and cells take pixel insets and a top, middle or bottom anchor. Set `wrap` to `false` for a text box whose line breaks are already fixed.
- A line runs from the top left of its box to the bottom right. Use `flipX` and `flipY` for the other directions. An end sticks to an element by its slide-local id and the connection site of its PowerPoint preset. On a rectangle, sites 0 to 3 are top, left, bottom and right.
- Give each crop as the fraction cut from that side. A drawing, frame or video takes the bytes of its still picture.
- Omit cells covered by a span. Give a value for every category of a chart, with `null` for a gap. Point charts use markers on a category axis.
- Put any effects outside the model in `unsupported`, one description per loss. Each notice names the slide, the element (`null` for the slide itself) and the loss. Invalid measurements, duplicate element ids, broken table grids and inconsistent chart columns reject the write.

| Folder | Holds |
|---|---|
| [model](src/model) | What the caller supplies and gets back |
| [office](src/office) | XML, relationships, content types and ZIP entries with a fixed date |
| [presentation](src/presentation) | Slides, masters, notes and the theme |
| [drawing](src/drawing) | Slide objects, text, paint and table grids |
| [chart](src/chart) | The chart and its embedded workbook |

Set `PPTX_SAMPLE` to a folder when running `pnpm pptx:sample` to write `survey.pptx` there.
