import { type Area, middleOf, type Point } from "../geometry/area.js";

/** A place between things that stand in a row or a column. */
export interface FlowSlot {
  /** The number of the thing that it is beside. */
  beside: number;
  side: "before" | "after";
  /** Where to show it: a line without a width. */
  line: Area;
}

const distanceTo = ({ left, top, width, height }: Area, { x, y }: Point): number =>
  Math.hypot(Math.max(left - x, 0, x - left - width), Math.max(top - y, 0, y - top - height));

const lineAt = ({ left, top, width, height }: Area, { axis, isPast, gap }: { axis: "x" | "y"; isPast: boolean; gap: number }): Area =>
  axis === "x" ? { left: isPast ? left + width + gap : left - gap, top, width: 0, height } : { left, top: isPast ? top + height + gap : top - gap, width, height: 0 };

/** The place that a point is at among things that follow each other along an axis. `gap` is how far from a thing it shows. */
export const slotAt = (point: Point, { areas, axis, gap }: { areas: readonly Area[]; axis: "x" | "y"; gap: number }): FlowSlot | undefined => {
  const [nearest] = areas.map((area, beside) => ({ area, beside, distance: distanceTo(area, point) })).toSorted((one, other) => one.distance - other.distance);
  if (nearest === undefined) return undefined;
  const isPast = point[axis] > middleOf(nearest.area)[axis];
  return { beside: nearest.beside, side: isPast ? "after" : "before", line: lineAt(nearest.area, { axis, isPast, gap }) };
};
