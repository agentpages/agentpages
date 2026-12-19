# @agentpages/renderer

The `Renderer` of a Store of the [agentpages protocol](../../spec/agentpages.md). It takes pictures of pages in Chromium, through Playwright.

```ts
import { createRenderer, whyNot } from "@agentpages/renderer";
import { startChromium } from "@agentpages/renderer/chromium";

const start = () => startChromium(origin);

const problem = await whyNot(start());

const renderer = problem === undefined ? createRenderer({ limits, address, start }) : undefined;
```

`whyNot` resolves with why no browser runs on this computer, or with nothing when one does. `pnpm exec playwright-core install --only-shell chromium` installs the one that Playwright pins. `address` says where the document is that frames the page of a job: its only frame is the page. That frame may first hold another document, whose root has the attribute `OPENING_MARK`. The document has a global `inspectPage(parts)` for a job with `inspect`, which asks the view of the page for them: it resolves with the `Inspection`, or with nothing when the view has no parts. The picture is then taken as soon as the last part is painted. For a job whose `print` is a `SheetsFile`, it has a global `printPage(asked)`, which resolves with the `Printout`, or with nothing when the view lays out no sheets. For a job with `export`, it has a global `exportPage(asked)`, which resolves with the file the view made, sent in place of the picture, or with nothing. `close` ends the render that runs, and every later one rejects.

## A process for each render

A page is untrusted, and Playwright reads whatever it says: one that writes 512 MB to its console stops the process that listens. So each render is a process of its own, with a browser and a proxy of its own, and only a part of the environment. Nothing of one render is there for another.

- The process gets one task and sends one picture. What it sends of a page is a PNG and a few short strings.
- The JavaScript heap of the process has at most 512 MB. The memory of the process and of all under it, the browser included, is added up, and past 2 GB the process is killed. The next look begins a quarter of a second after the last one ended, and a page can go past the limit between two. On macOS `footprint` measures the memory, with what the system compressed or swapped out of it. Elsewhere `ps` does, and what is swapped out is not counted. What a page writes to the disk is not bounded.
- A renderer keeps no queue: the Store asks for one render at a time.
- A block of the page is shown alone by moving and enlarging the frame that holds the page, so the browser draws it with as many pixels as the picture has, and the page learns nothing of it.
- A process has 15 seconds to open the page, `settleTimeoutMs` for the page to settle, or to show its parts, and 5 more to take the picture. Then it is asked to end, and killed 5 seconds later. One that ends with the page open is an `overrun`, and one that never opened it rejects.
- A process ends when the one that started it does, and its browser ends with it. The folder it writes to is removed, unless the one that started it was killed.

## Printing

Chromium prints a whole document and not one frame of it. So once the page has settled, or its view has laid it out on sheets, the process takes an MHTML archive of the document, puts the framed page first in it, and opens that file with no scripts and no network. What it prints is A4, as a PDF, unless the page sets the size of its sheets. For `png` it takes a PNG of each sheet of that file instead, at the size of the sheet, and sends them in a ZIP, named `001.png` on.

## The network of a page

`startProxy(network)` starts the HTTP proxy through which a browser makes every connection. For each one it looks the name up once, checks the address, and dials that address. A connection to an address that is not of the public internet, or that is one of this computer, is closed without an answer. A redirect is a new connection, and the browser connects to nothing itself, so neither a redirect nor a name that changes its address gets around the check. The one exception is the origin of the deployment and those under it, at the port of the deployment. They are dialed where the host of the deployment leads, this computer included, whatever a name under it answers.

## Where things are

| Folder | What it holds |
|---|---|
| `src/process` | What the renderer and the process of a render say to each other, and when it ends |
| `src/page` | What the process does: when a page has settled, and what went wrong in it |
| `src/network` | The proxy |
| `browser` | `startChromium`, and the process itself: everything that needs Playwright. No test in Node reaches it |
