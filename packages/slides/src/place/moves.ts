import type { PlacedSlide } from "./order.js";

export type Move = "next" | "back" | "first" | "last";

/** Where a person is in a show: at a slide, or past the last one. */
export type Where = PlacedSlide | "end";

/** Where a person is in a deck, and whether they show it. */
export interface ShowPosition {
  isShow: boolean;
  /** Undefined when the deck has no slides. */
  at: Where | undefined;
}

/** The slide that a move leads to from a number. Undefined when there is none. */
const movedTo = (slides: readonly PlacedSlide[], { from, move }: { from: number; move: Move }): PlacedSlide | undefined => {
  if (move === "first") return slides[0];
  if (move === "last") return slides.at(-1);
  return move === "next" ? slides.find(({ number }) => number > from) : slides.findLast(({ number }) => number < from);
};

const numberOf = (slides: readonly PlacedSlide[], at: ShowPosition["at"]): number => (at === "end" ? slides.length + 1 : (at?.number ?? 0));

/** Where going on leads when no slide is left: to the end, and from there out of the show. */
const pastLast = (slides: readonly PlacedSlide[], at: ShowPosition["at"]): ShowPosition => (at === "end" ? { isShow: false, at: slides.at(-1) } : { isShow: true, at: "end" });

/** Goes through a deck. A show passes over the skipped slides and has an end. */
export const moved = (slides: readonly PlacedSlide[], { position: { isShow, at }, move }: { position: ShowPosition; move: Move }): ShowPosition => {
  const shown = isShow ? slides.filter(({ isSkipped }) => !isSkipped) : slides;
  const to = movedTo(shown, { from: numberOf(slides, at), move });
  return to === undefined && isShow && move === "next" ? pastLast(slides, at) : { isShow, at: to ?? at };
};

/** Where a person is after the deck changed: at the same slide, or at the one that took its place. */
export const kept = (slides: readonly PlacedSlide[], { isShow, at }: ShowPosition): ShowPosition => {
  if (at === "end") return { isShow, at };
  const same = slides.find(({ id }) => id === at?.id) ?? slides[Math.min(at?.number ?? 1, slides.length) - 1];
  return { isShow: isShow && same !== undefined, at: same };
};

/** Starts a show, when there is something to show, or leaves it for the slide it is at. */
export const turned = (slides: readonly PlacedSlide[], { at, isShow }: ShowPosition): ShowPosition => ({ isShow: isShow && at !== undefined, at: at === "end" ? slides.at(-1) : at });
