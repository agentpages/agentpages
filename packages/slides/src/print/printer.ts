import { make } from "@agentpages/parts";
import { MAX_INSPECTED, type Printout, type ViewPrintParams } from "@agentpages/protocol";
import { SlideView } from "../draw/slide-view.js";
import type { Holder, StillSlide } from "../still/held.js";
import { drawStill, showAt, stillPlace, type StillSource } from "../still/still.js";
import { lossesOf } from "./losses.js";
import { pose } from "./poster.js";
import { soften } from "./soft.js";

/** Lays the slides of a deck out for a file: each on a sheet of its own size, one under the other, in place of all else. */
export class Printer {
  readonly element: HTMLElement = stillPlace("sheets");
  readonly #from: StillSource;

  constructor(from: StillSource) {
    this.#from = from;
  }

  /** Waits until there is a deck. */
  async print(asked: ViewPrintParams): Promise<Printout> {
    const deck = await this.#from.holder.deck;
    const { seq, slides, canvas } = deck;
    const { part } = asked;
    const sheets = slides.filter(({ id, isSkipped }) => (part === undefined ? !isSkipped : id === part));
    const left = part === undefined ? slides.filter(({ isSkipped }) => isSkipped) : [];
    this.#open(deck, sheets);
    await sheets.reduce<Promise<void>>(async (before, slide) => {
      await before;
      const view = await this.#lay(deck, slide);
      await soften(view.section);
    }, Promise.resolve());
    return { seq, parts: slides.map(({ id }) => id).slice(0, MAX_INSPECTED), sheets: sheets.map(({ id }) => id), sheet: canvas, losses: lossesOf({ sheets, left }) };
  }

  /** A browser prints only the destinations that links of the page itself name, and those of a slide are in its shadow. */
  #open({ canvas }: Awaited<Holder["deck"]>, sheets: readonly StillSlide[]): void {
    const { element } = this;
    showAt(element, canvas);
    element.replaceChildren(make("style", { children: [`@page { size: ${String(canvas.width)}px ${String(canvas.height)}px; margin: 0; }`] }), make("nav", { attributes: { "aria-hidden": "true" }, children: sheets.map(({ id }) => make("a", { attributes: { href: `#${id}` } })) }));
  }

  /** A link in the deck leads to a slide by its id, which the sheet has. */
  async #lay({ theme, canvas }: Awaited<Holder["deck"]>, slide: StillSlide): Promise<SlideView> {
    const view = new SlideView();
    this.element.append(make("div", { attributes: { class: "sheet", id: slide.id }, children: [view.element] }));
    await drawStill(view, { ...slide, theme, pictures: this.#from.pictures });
    await Promise.all([...view.section.querySelectorAll("video")].map(pose));
    view.fit(canvas);
    view.keepStyles();
    return view;
  }
}
