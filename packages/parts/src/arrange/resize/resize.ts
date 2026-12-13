import { type Area, middleOf, minus, plus, type Point } from "../geometry/area.js";
import { areaAt, type TurnedArea, turnedPoint } from "../geometry/turn.js";
import { type HandleName, REACHES } from "./handles.js";

/** The least that a side may be. */
const LEAST = 8;

export interface Pull {
  handle: HandleName;
  /** How far the handle was dragged. */
  by: Point;
  keepsRatio: boolean;
}

type Size = Pick<Area, "width" | "height">;

/** How many times as large the box is that keeps its ratio: what the pull asks for along the side that it changes most. */
const growthOf = (from: Size, { width, height }: Size): number => {
  const [across, down] = [width / from.width, height / from.height];
  return Math.max(Math.abs(across - 1) >= Math.abs(down - 1) ? across : down, LEAST / Math.min(from.width, from.height));
};

const sizeBy = (from: Size, { reach, by, keepsRatio }: { reach: Point; by: Point; keepsRatio: boolean }): Size => {
  const free = { width: from.width + reach.x * by.x, height: from.height + reach.y * by.y };
  if (!keepsRatio) return { width: reach.x === 0 ? from.width : Math.max(LEAST, free.width), height: reach.y === 0 ? from.height : Math.max(LEAST, free.height) };
  const growth = growthOf(from, free);
  return { width: from.width * growth, height: from.height * growth };
};

/** A box after one of its handles was dragged. What is opposite the handle stays where it is. */
export const resized = (from: TurnedArea, { handle, by, keepsRatio }: Pull): TurnedArea => {
  const { angle } = from;
  const reach = REACHES[handle];
  const size = sizeBy(from, { reach, by: turnedPoint(by, -angle), keepsRatio });
  const toFixed = ({ width, height }: Size): Point => turnedPoint({ x: (-reach.x * width) / 2, y: (-reach.y * height) / 2 }, angle);
  const fixed = plus(middleOf(from), toFixed(from));
  return { ...areaAt(minus(fixed, toFixed(size)), size), angle };
};

/** A box that stands in another one, after that became a third. */
export const carried = <A extends Area>(area: A, [from, to]: [Area, Area]): A => {
  const [across, down] = [to.width / from.width, to.height / from.height];
  return { ...area, left: to.left + (area.left - from.left) * across, top: to.top + (area.top - from.top) * down, width: area.width * across, height: area.height * down };
};
