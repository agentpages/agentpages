# @agentpages/whiteboard

The type of whiteboards of the [agentpages protocol](../../spec/agentpages.md), and the view that shows a board. Its model is [@agentpages/board](../board/README.md).

## The type

```ts
import { whiteboardType } from "@agentpages/whiteboard";

const { typeId, title, description, instructions, collections, exports, content } = whiteboardType(html);
```

`whiteboardType(html)` is the input of `types_publish` without its `opId` and `baseVersion`.

## The view

```ts
await mountWhiteboardView(element, ports);
```

`mountWhiteboardView` connects through the [client](../client/README.md) and shows the board. Who may write the page changes the board there; all others read it. The build puts it, with [view.css](browser/view.css), into the one file `@agentpages/whiteboard/view.html`, the `html` of `whiteboardType`.

| Folder | Holds |
|---|---|
| [live](src/live) | Follows the document of the board, and saves each step of a person as one commit |
| [canvas](src/canvas) | What is in sight: the camera, the hand, the keys and the dots |
| [draw](src/draw) | Each kind of element, and `Scene`, which draws only what changed |
| [session](src/session) | What a person has selected, and what they are doing, which is shown before it is written |
| [hands](src/hands) | The pointer, the keys and the tools, on the gestures of [@agentpages/parts](../parts/README.md) |
| [steps](src/steps) | What is done at once to all that is selected: copies, the clipboard, order and groups |
| [words](src/words) | The field that a person types in |
| [view](src/view) | The whole: the canvas, the buttons over it, the board in words, and what it is changed by |

- **Moving.** A wheel, two fingers, the middle button, the hand tool and a drag with Space move the board. For who only reads it any drag does. A wheel with Ctrl or ⌘, and two fingers, change its size about the pointer. Arrows move it, with Shift by half a view. `+`, `-`, Ctrl+0 and Shift+1 go to a size up, a size down, 100% and all of it. A double click shows one element, or on empty board all of it.
- **A step.** A gesture shows on the board what it would write, and writes it as one commit once the person lets go. What another person writes meanwhile is drawn, and the gesture goes on from there.
- **Ends of lines.** An end binds to the element on top under the pointer, or within 10 px of the screen of it. With Alt it binds to nothing, and with Shift the line goes at a multiple of 15°.
- **In sight.** A board opens whole, and stays so as it grows until a person moves it.
- **Hidden.** What is more than a view away is `display: none`. So the canvas is hidden from a screen reader, which gets [a list in words](src/view/reading.ts) of everything in the order it is painted.
- **Words.** They are laid out at their size, and those that do not fit are made smaller together, so that the browser lays a board out a few times and not once for each element. What is hidden waits until it shows.
- **One layer.** An element is not positioned, as Chromium makes a layer of each that is. All share one cell of a grid, and their margins say where they are. The world has edges that cut off what is outside, far beyond what is on it: without them Chromium compares each element with all before it. A frame of 5,000 elements takes 17 ms so, and 800 ms without the edges.
- **Sharp.** While the board moves the browser moves one picture of it. After 150 ms at rest the board is put on whole px and drawn at its size.
- **Where a pointer is.** `Canvas.pointerAt(event)` gives the point of the board and the element there. Tools go by it.
- **Colours.** Those of the palette and of the interface are the variables at the top of [view.css](browser/view.css), for light and dark.
