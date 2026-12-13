import type { BoardPoint } from "@agentpages/protocol";
import type { BoardEnd, BoardLine, ElementById } from "../elements/types.js";
import { type BoxedElement, ownBox } from "./boxed.js";

/** How far from the outline of an element a line that is bound to it stops. */
const GAP = 4;

/** Where an end of a line is drawn towards, and the element there, if it is bound to one. */
interface Aim {
  centre: BoardPoint;
  element?: BoxedElement;
}

const centreOf = (element: BoxedElement): BoardPoint => {
  const { x, y, w, h } = ownBox(element);
  return { x: x + w / 2, y: y + h / 2 };
};

const aimOf = (end: BoardEnd, elementOf: ElementById): Aim | undefined => {
  if ("x" in end) return { centre: end };
  const element = elementOf(end.element);
  return element !== undefined && "size" in element ? { centre: centreOf(element), element } : undefined;
};

/** How much of a way from the centre of an element is inside its outline. */
const insideOf = (element: BoxedElement, { x, y }: BoardPoint): number => {
  const [across, down] = [(2 * Math.abs(x)) / element.size[0], (2 * Math.abs(y)) / element.size[1]];
  const shape = element.kind === "shape" ? element.shape : "rect";
  return 1 / { rect: Math.max(across, down), ellipse: Math.hypot(across, down), diamond: across + down }[shape];
};

/** How much of the way to the other end a line leaves out at an end. */
const leftOut = ({ element }: Aim, way: BoardPoint): number => (element === undefined ? 0 : insideOf(element, way) + GAP / Math.hypot(way.x, way.y));

/** Whether two ends are at one element, between which there is no line. */
const isLoop = (from: Aim, to: Aim): boolean => from.element !== undefined && from.element.id === to.element?.id;

const between = (from: Aim, to: Aim): [BoardPoint, BoardPoint] => {
  const way = { x: to.centre.x - from.centre.x, y: to.centre.y - from.centre.y };
  if (way.x === 0 && way.y === 0) return [from.centre, from.centre];
  const at = (share: number): BoardPoint => ({ x: from.centre.x + way.x * share, y: from.centre.y + way.y * share });
  const [start, end] = [leftOut(from, way), 1 - leftOut(to, way)];
  return start < end ? [at(start), at(end)] : [at((start + end) / 2), at((start + end) / 2)];
};

/**
 * Where a line begins and ends: on the way between the centres of what it is bound to, and 4 units before the outline
 * of each. Both are one point where there is no room between them. None while an end is at an element that is not there
 * or that holds no end, or both are at one element.
 */
export const lineEnds = ({ from, to }: Pick<BoardLine, "from" | "to">, elementOf: ElementById): [BoardPoint, BoardPoint] | undefined => {
  const [start, end] = [aimOf(from, elementOf), aimOf(to, elementOf)];
  return start === undefined || end === undefined || isLoop(start, end) ? undefined : between(start, end);
};
