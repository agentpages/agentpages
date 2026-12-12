import type { Placed } from "./order.js";

export type Move = "next" | "back" | "first" | "last";

/** Where a person is in a show: at a slide, or past the last one. */
export type Where = Placed | "end";

/** Where a person is in a deck, and whether they show it. */
export interface Position {
  isShow: boolean;
  /** Undefined when the deck has no slides. */
  at: Where | undefined;
}

/** The slide that a move leads to from a number. Undefined when there is none. */
const movedTo = (slides: readonly Placed[], { from, move }: { from: number; move: Move }): Placed | undefined => {
  if (move === "first") return slides[0];
  if (move === "last") return slides.at(-1);
  return move === "next" ? slides.find(({ number }) => number > from) : slides.findLast(({ number }) => number < from);
};

/** Goes through a deck. A show passes over the skipped slides and has an end, and whoever goes on from there leaves it. */
export const moved = (slides: readonly Placed[], { position: { isShow, at }, move }: { position: Position; move: Move }): Position => {
  const from = at === "end" ? slides.length + 1 : (at?.number ?? 0);
  const to = movedTo(isShow ? slides.filter(({ isSkipped }) => !isSkipped) : slides, { from, move });
  if (to !== undefined || !isShow || move !== "next") return { isShow, at: to ?? at };
  return at === "end" ? { isShow: false, at: slides.at(-1) } : { isShow, at: "end" };
};

/** Where a person is after the deck changed: at the same slide, or at the one that took its place. */
export const kept = (slides: readonly Placed[], { isShow, at }: Position): Position => {
  if (at === "end") return { isShow, at };
  const same = slides.find(({ id }) => id === at?.id) ?? slides[Math.min(at?.number ?? 1, slides.length) - 1];
  return { isShow: isShow && same !== undefined, at: same };
};

/** Starts a show, when there is something to show, or leaves it for the slide it is at. */
export const turned = (slides: readonly Placed[], { at, isShow }: Position): Position => ({ isShow: isShow && at !== undefined, at: at === "end" ? slides.at(-1) : at });
