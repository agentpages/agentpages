import { type Inspection, MAX_INSPECTED, type PartReport } from "@agentpages/protocol";
import { make } from "../dom/make.js";
import type { Pictures } from "../draw/pictures.js";
import { SlideView } from "../draw/slide-view.js";
import type { DeckNow } from "../live/feed.js";
import { type ShownDeck, shownDeck } from "../view/shown.js";
import { findingsOn } from "./findings.js";

/** A deck with its slides as one commit left them, whatever others change while they are looked at. */
interface HeldDeck extends Pick<ShownDeck, "canvas" | "theme"> {
  seq: number;
  slides: ReadonlyMap<string, ReturnType<ShownDeck["slide"]>>;
}

const heldDeck = (now: DeckNow): HeldDeck => {
  const { canvas, theme, slides, slide } = shownDeck(now);
  return { seq: now.seq, canvas, theme, slides: new Map(slides.map(({ id }) => [id, slide(id)])) };
};

/** Resolves once a picture can be drawn, or cannot be had. */
const loaded = async (picture: HTMLImageElement): Promise<void> => {
  if (picture.hasAttribute("src")) await picture.decode().catch(() => {});
};

/** Shows slides one after the other, each alone and as large as there is room for, and says what looks wrong on them. */
export class Inspector {
  readonly element: HTMLElement = make("div", { attributes: { class: "inspected", hidden: "" } });
  readonly #pictures: Pictures;
  #deck: Promise<HeldDeck>;
  #came: (first: HeldDeck) => void = () => {};

  constructor(pictures: Pictures) {
    this.#pictures = pictures;
    this.#deck = new Promise((resolve) => {
      this.#came = resolve;
    });
  }

  /** Takes the deck as it is now. */
  show(now: DeckNow): void {
    const deck = heldDeck(now);
    this.#came(deck);
    this.#deck = Promise.resolve(deck);
  }

  /** Waits until there is a deck. */
  async inspect(parts: readonly string[]): Promise<Inspection> {
    const deck = await this.#deck;
    const reports = await parts
      .flatMap((part) => {
        const slide = deck.slides.get(part);
        return slide === undefined ? [] : [{ part, ...slide }];
      })
      .reduce<Promise<PartReport[]>>(async (before, slide) => [...(await before), await this.#report(deck, slide)], Promise.resolve([]));
    return { seq: deck.seq, parts: [...deck.slides.keys()].slice(0, MAX_INSPECTED), reports };
  }

  async #report({ canvas, theme }: HeldDeck, { part, ...slide }: ReturnType<ShownDeck["slide"]> & { part: string }): Promise<PartReport> {
    const asked: Promise<unknown>[] = [];
    const address: Pictures["address"] = (file, crop) => {
      const found = this.#pictures.address(file, crop);
      asked.push(found);
      return found;
    };
    const { element } = this;
    const view = new SlideView();
    element.hidden = false;
    element.style.setProperty("--slide-width", String(canvas.width));
    element.style.setProperty("--slide-height", String(canvas.height));
    element.replaceChildren(view.element);
    view.draw({ ...slide, theme, pictures: { address }, isStill: true });
    await Promise.all(asked);
    await Promise.all([...view.section.querySelectorAll("img")].map(loaded));
    view.fit({ width: element.clientWidth, height: element.clientHeight });
    return { part, ...findingsOn(view.section) };
  }
}
