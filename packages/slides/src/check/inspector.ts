import { type Inspection, MAX_INSPECTED, type PartReport } from "@agentpages/protocol";
import { make } from "../dom/make.js";
import { SlideView } from "../draw/slide-view.js";
import type { StillDeck, StillSlide } from "../still/held.js";
import { drawStill, showAt, type StillSource } from "../still/still.js";
import { findingsOn } from "./findings.js";

/** Shows slides one after the other, each alone and as large as there is room for, and says what looks wrong on them. */
export class Inspector {
  readonly element: HTMLElement = Object.assign(make("div", { attributes: { class: "inspected" } }), { hidden: true });
  readonly #from: StillSource;

  constructor(from: StillSource) {
    this.#from = from;
  }

  /** Waits until there is a deck. */
  async inspect(parts: readonly string[]): Promise<Inspection> {
    const deck = await this.#from.holder.deck;
    const reports = await parts
      .flatMap((part) => deck.slides.find(({ id }) => id === part) ?? [])
      .reduce<Promise<PartReport[]>>(async (before, slide) => [...(await before), await this.#report(deck, slide)], Promise.resolve([]));
    return { seq: deck.seq, parts: deck.slides.map(({ id }) => id).slice(0, MAX_INSPECTED), reports };
  }

  async #report({ canvas, theme }: StillDeck, slide: StillSlide): Promise<PartReport> {
    const { element } = this;
    const view = new SlideView();
    showAt(element, canvas);
    element.replaceChildren(view.element);
    await drawStill(view, { ...slide, theme, pictures: this.#from.pictures });
    view.fit({ width: element.clientWidth, height: element.clientHeight });
    return { part: slide.id, ...findingsOn(view) };
  }
}
