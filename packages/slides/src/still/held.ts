import type { DeckNow } from "../live/feed.js";
import type { PlacedSlide } from "../place/order.js";
import { type ShownDeck, shownDeck } from "../view/shown.js";

/** A slide with its place in the deck. */
export type StillSlide = PlacedSlide & ReturnType<ShownDeck["slide"]>;

/** A deck with its slides as one commit left them, whatever others change while they are looked at. */
export interface StillDeck extends Pick<ShownDeck, "canvas" | "theme"> {
  seq: number;
  slides: StillSlide[];
}

const heldDeck = (now: DeckNow): StillDeck => {
  const { canvas, theme, slides, slide } = shownDeck(now);
  const held = (placed: PlacedSlide): StillSlide => ({ ...placed, ...slide(placed.id) });
  return { seq: now.seq, canvas, theme, slides: slides.map(held) };
};

/** Has the last deck there is, for whoever looks at it as one commit left it. */
export class Holder {
  /** Resolves once there is a deck. */
  deck: Promise<StillDeck>;
  #came: (first: StillDeck) => void = () => {};

  constructor() {
    this.deck = new Promise((resolve) => {
      this.#came = resolve;
    });
  }

  /** Takes the deck as it is now. */
  show(now: DeckNow): void {
    const deck = heldDeck(now);
    this.#came(deck);
    this.deck = Promise.resolve(deck);
  }
}
