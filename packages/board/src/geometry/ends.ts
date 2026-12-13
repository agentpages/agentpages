import type { BoardPoint } from "@agentpages/protocol";
import type { BoardEnd, BoardLine, ElementById } from "../elements/types.js";
import { type BoxedElement, ownBox } from "./boxed.js";
import { asideOf } from "./bundle.js";
import { insideOf, reachOf } from "./outline.js";

type Ends = Pick<BoardLine, "from" | "to">;

/** What the ends of a line depend on. A board is one. */
export interface LineSurroundings {
  elementOf: ElementById;
  /** The lines between the same two elements as a line, and it, by their ids. */
  bundleOf: (id: string) => readonly BoardLine[];
}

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

/** Whether two ends are at one element, between which there is no line. */
const isLoop = (from: Aim, to: Aim): boolean => from.element !== undefined && from.element.id === to.element?.id;

const aimsOf = ({ from, to }: Ends, elementOf: ElementById): [Aim, Aim] | undefined => {
  const [start, end] = [aimOf(from, elementOf), aimOf(to, elementOf)];
  return start === undefined || end === undefined || isLoop(start, end) ? undefined : [start, end];
};

/** Whether a line is there: each element that it names is, and holds an end, and they are not one. */
export const isLineThere = (line: Ends, elementOf: ElementById): boolean => aimsOf(line, elementOf) !== undefined;

const backwards = ({ x, y }: BoardPoint): BoardPoint => ({ x: -x, y: -y });

/** How much of the way to the other end a line leaves out at an end, when it goes beside the centre. */
const leftOut = ({ element }: Aim, { way, beside }: { way: BoardPoint; beside: BoardPoint }): number =>
  element === undefined ? 0 : insideOf(element, { from: beside, way }) + GAP / Math.hypot(way.x, way.y);

/** The share of the elements, from their centres to their sides, that lines beside each other keep to. */
const KEPT = 0.75;

/** How far beside the centres a line goes, for those between the same two elements. It is the same direction whichever way each of them goes. */
const besideOf = (id: string, { aims: [from, to], bundle, way }: { aims: [Aim, Aim]; bundle: readonly BoardLine[]; way: BoardPoint }): BoardPoint => {
  if (from.element === undefined || to.element === undefined) return { x: 0, y: 0 };
  const [first] = [from.element.id, to.element.id].toSorted();
  const { x, y } = from.element.id === first ? way : backwards(way);
  const across = { x: -y / Math.hypot(x, y), y: x / Math.hypot(x, y) };
  const aside = asideOf(id, { bundle, across, room: KEPT * Math.min(reachOf(from.element, across), reachOf(to.element, across)) });
  return { x: across.x * aside, y: across.y * aside };
};

/**
 * Where a line begins and ends: on the way between the centres of what it is bound to, and 4 units before the outline
 * of each. Lines between the same two elements go beside that way, each with room for its words. Both ends are one point
 * where there is no room between the elements. None while an end is at an element that is not there or that holds no end,
 * or both are at one element.
 */
export const lineEnds = (line: Pick<BoardLine, "id" | "from" | "to">, { elementOf, bundleOf }: LineSurroundings): [BoardPoint, BoardPoint] | undefined => {
  const aims = aimsOf(line, elementOf);
  if (aims === undefined) return undefined;
  const [from, to] = aims;
  const way = { x: to.centre.x - from.centre.x, y: to.centre.y - from.centre.y };
  if (way.x === 0 && way.y === 0) return [from.centre, from.centre];
  const beside = besideOf(line.id, { aims, bundle: bundleOf(line.id), way });
  const at = (share: number): BoardPoint => ({ x: from.centre.x + beside.x + way.x * share, y: from.centre.y + beside.y + way.y * share });
  const [start, end] = [leftOut(from, { way, beside }), 1 - leftOut(to, { way: backwards(way), beside })];
  const middle = (start + end) / 2;
  return [at(Math.min(start, middle)), at(Math.max(end, middle))];
};
