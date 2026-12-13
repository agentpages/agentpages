import type { BoardBox, BoardPoint } from "@agentpages/protocol";
import type { BoardLine } from "../elements/types.js";

export const boundTo = ({ from, to }: BoardLine, id: string): boolean =>
  ("element" in from && from.element === id) || ("element" in to && to.element === id);

export const touches = (a: BoardBox, b: BoardBox): boolean =>
  a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;

const reaches = ([start, end]: [number, number], [edge, length]: [boolean, number]): boolean =>
  edge ? start <= end : start < end && length > 0;

const outside = (lo: number, hi: number): boolean => lo > 0 || hi < 0;

const onOrOutside = (lo: number, hi: number): boolean => lo >= 0 || hi <= 0;

export const intersects = ([from, to]: [BoardPoint, BoardPoint], [box, edge]: [BoardBox, boolean]): boolean => {
  const misses = edge ? outside : onOrOutside;
  let start = 0;
  let end = 1;
  for (const axis of ["x", "y"] as const) {
    const delta = to[axis] - from[axis];
    const lo = box[axis] - from[axis];
    const hi = lo + (axis === "x" ? box.w : box.h);
    if (delta === 0 && misses(lo, hi)) return false;
    if (delta === 0) continue;
    start = Math.max(start, Math.min(lo / delta, hi / delta));
    end = Math.min(end, Math.max(lo / delta, hi / delta));
  }
  return reaches([start, end], [edge, Math.hypot(to.x - from.x, to.y - from.y)]);
};
