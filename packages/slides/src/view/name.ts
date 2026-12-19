import type { PlacedSlide } from "../place/order.js";
import type { ShownDeck } from "./shown.js";

/** A slide in words, for who does not see it. */
export const nameOf = ({ slides, title }: ShownDeck, { id, number, isSkipped }: PlacedSlide): string => {
  const called = title(id);
  return `Slide ${String(number)} of ${String(slides.length)}${isSkipped ? ", skipped" : ""}${called === "" ? "" : `: ${called}`}`;
};
