import type { BoardBox, BoardPoint } from "@agentpages/protocol";
import type { BoardElement } from "../elements/types.js";
import { ownBox } from "./boxed.js";
import { lineEnds, type LineSurroundings } from "./ends.js";
import { pointsOf } from "./pen.js";

const around = (points: readonly BoardPoint[]): BoardBox => {
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
};

/** The box that one or more boxes fill. */
export const boxOfBoxes = (boxes: readonly [BoardBox, ...BoardBox[]]): BoardBox =>
  around(boxes.flatMap(({ x, y, w, h }) => [{ x, y }, { x: x + w, y: y + h }]));

/** The box that some boxes fill. None of no boxes. */
export const boxAround = (boxes: readonly BoardBox[]): BoardBox | undefined => {
  const [first, ...rest] = boxes;
  return first === undefined ? undefined : boxOfBoxes([first, ...rest]);
};

/** The box of an element that has an `at` position. */
export const placedBox = (element: Extract<BoardElement, { at: unknown }>): BoardBox =>
  element.kind === "pen" ? around(pointsOf(element)) : ownBox(element);

/** The box of an element, without what its line, its words or its head take around it. None of a group, whose box is that of what it holds. */
export const boxOf = (element: BoardElement, surroundings: LineSurroundings): BoardBox | undefined => {
  if ("at" in element) return placedBox(element);
  if (element.kind === "group") return undefined;
  const ends = lineEnds(element, surroundings);
  return ends && around(ends);
};
