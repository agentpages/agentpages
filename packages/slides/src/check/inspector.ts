import { type Inspection, MAX_INSPECTED, type PartReport } from "@agentpages/protocol";
import { make } from "../dom/make.js";
import type { Pictures } from "../draw/pictures.js";
import { SlideView } from "../draw/slide-view.js";
import type { DeckNow } from "../live/feed.js";
import { type ShownDeck, shownDeck } from "../view/shown.js";
import { findingsOn } from "./findings.js";

/** Resolves once a picture can be drawn, or cannot be had. */
const loaded = async (picture: HTMLImageElement): Promise<void> => {
  if (picture.hasAttribute("src")) await picture.decode().catch(() => {});
};

/** Shows slides one after the other, each alone and as large as there is room for, and says what looks wrong on them. */
export class Inspector {
  readonly element: HTMLElement = make("div", { attributes: { class: "inspected", hidden: "" } });
  readonly #pictures: Pictures;
  #deck: Promise<ShownDeck>;
  #came: (first: ShownDeck) => void = () => {};

  constructor(pictures: Pictures) {
    this.#pictures = pictures;
    this.#deck = new Promise((resolve) => {
      this.#came = resolve;
    });
  }

  /** Takes the deck as it is now. */
  show(now: DeckNow): void {
    const deck = shownDeck(now);
    this.#came(deck);
    this.#deck = Promise.resolve(deck);
  }

  /** Waits until there is a deck. What others change meanwhile may show on the slides that are still to come. */
  async inspect(parts: readonly string[]): Promise<Inspection> {
    const deck = await this.#deck;
    const there = deck.slides.map(({ id }) => id);
    const reports = await parts
      .filter((id) => there.includes(id))
      .reduce<Promise<PartReport[]>>(async (before, part) => [...(await before), await this.#report(deck, part)], Promise.resolve([]));
    return { parts: there.slice(0, MAX_INSPECTED), reports };
  }

  async #report(deck: ShownDeck, part: string): Promise<PartReport> {
    const asked: Promise<unknown>[] = [];
    const address: Pictures["address"] = (file, crop) => {
      const found = this.#pictures.address(file, crop);
      asked.push(found);
      return found;
    };
    const { element } = this;
    const view = new SlideView();
    element.hidden = false;
    element.style.setProperty("--slide-width", String(deck.canvas.width));
    element.style.setProperty("--slide-height", String(deck.canvas.height));
    element.replaceChildren(view.element);
    view.draw({ ...deck.slide(part), theme: deck.theme, pictures: { address }, isStill: true });
    await Promise.all(asked);
    await Promise.all([...view.section.querySelectorAll("img")].map(loaded));
    view.fit({ width: element.clientWidth, height: element.clientHeight });
    return { part, ...findingsOn(view.section) };
  }
}
