import { type BoardBox, type BoardPoint, MOST_SIDE } from "@agentpages/protocol";
import type { BoardElement, BoardEnd, StoredProperties } from "../elements/types.js";
import { coordinate, pointsOf, strokeThrough } from "./pen.js";

/** From one box to another. */
export interface Scaling {
  from: BoardBox;
  to: BoardBox;
}

/** How much larger a side becomes. One of no length stays so. */
const ratio = (was: number, now: number): number => (was === 0 ? 1 : now / was);

const ratios = ({ from, to }: Scaling): { across: number; down: number } => ({ across: ratio(from.w, to.w), down: ratio(from.h, to.h) });

const scaledPoint = ({ x, y }: BoardPoint, scaling: Scaling): BoardPoint => {
  const { across, down } = ratios(scaling);
  return { x: scaling.to.x + (x - scaling.from.x) * across, y: scaling.to.y + (y - scaling.from.y) * down };
};

const wholePoint = (point: BoardPoint, scaling: Scaling): BoardPoint => {
  const { x, y } = scaledPoint(point, scaling);
  return { x: coordinate(x), y: coordinate(y) };
};

const side = (value: number): number => Math.min(Math.max(Math.round(value), 1), MOST_SIDE);

const scaledEnd = (end: BoardEnd, scaling: Scaling): BoardEnd => ("x" in end ? wholePoint(end, scaling) : end);

/**
 * What to write of an element so that it is in one box as it was in another. An end of a line that is bound stays so, and
 * of a group nothing is written: what it holds is scaled.
 */
export const scaled = (element: BoardElement, scaling: Scaling): StoredProperties => {
  if (element.kind === "group") return {};
  if (element.kind === "line") return { from: scaledEnd(element.from, scaling), to: scaledEnd(element.to, scaling) };
  if (element.kind === "pen") return strokeThrough(pointsOf(element).map((point) => scaledPoint(point, scaling)));
  const { across, down } = ratios(scaling);
  const { x, y } = wholePoint({ x: element.at[0], y: element.at[1] }, scaling);
  return { at: [x, y], size: [side(element.size[0] * across), side(element.size[1] * down)] };
};
