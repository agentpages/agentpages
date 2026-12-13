import type { BoardPoint } from "@agentpages/protocol";
import type { BoxedElement } from "./boxed.js";

type Outline = "rect" | "ellipse" | "diamond";

const outlineOf = (element: BoxedElement): Outline => (element.kind === "shape" ? element.shape : "rect");

/** A way on an element, as if the element reached 1 from its centre to each side. */
const scaledTo = ({ size: [w, h] }: BoxedElement, { x, y }: BoardPoint): BoardPoint => ({ x: (2 * x) / w, y: (2 * y) / h });

/** What is on the edge of a polygon has 1 as its product with one of these. */
const EDGES = {
  rect: [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }],
  diamond: [{ x: 1, y: 1 }, { x: -1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: -1 }],
} as const;

const times = (one: BoardPoint, other: BoardPoint): number => one.x * other.x + one.y * other.y;

const leavesCircle = (from: BoardPoint, way: BoardPoint): number => {
  const [along, length] = [times(from, way), times(way, way)];
  return (Math.sqrt(along ** 2 - length * (times(from, from) - 1)) - along) / length;
};

/** How much of a way is inside the outline of an element, from a point in it, given from its centre. */
export const insideOf = (element: BoxedElement, { from, way }: { from: BoardPoint; way: BoardPoint }): number => {
  const outline = outlineOf(element);
  const [start, along] = [scaledTo(element, from), scaledTo(element, way)];
  if (outline === "ellipse") return leavesCircle(start, along);
  return Math.min(...EDGES[outline].filter((edge) => times(edge, along) > 0).map((edge) => (1 - times(edge, start)) / times(edge, along)));
};

/** How far an element reaches from its centre in a direction. */
export const reachOf = (element: BoxedElement, { x, y }: BoardPoint): number => {
  const [across, down] = [(Math.abs(x) * element.size[0]) / 2, (Math.abs(y) * element.size[1]) / 2];
  return { rect: across + down, ellipse: Math.hypot(across, down), diamond: Math.max(across, down) }[outlineOf(element)];
};

/** Whether a point is inside the outline of an element. */
export const holds = (element: BoxedElement, { x, y }: BoardPoint): boolean => {
  const { at: [left, top], size: [w, h] } = element;
  const from = scaledTo(element, { x: x - left - w / 2, y: y - top - h / 2 });
  const outline = outlineOf(element);
  return outline === "ellipse" ? Math.hypot(from.x, from.y) <= 1 : EDGES[outline].every((edge) => times(edge, from) <= 1);
};
