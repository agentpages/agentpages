import type { Point } from "../geometry/area.js";

/** The eight handles of a box, clockwise from its top left corner. */
export const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;

export type HandleName = (typeof HANDLES)[number];

/** The side that a handle is at on each axis: -1 is left or top, 1 right or bottom, and 0 neither. */
export const REACHES: Readonly<Record<HandleName, Point>> = {
  nw: { x: -1, y: -1 },
  n: { x: 0, y: -1 },
  ne: { x: 1, y: -1 },
  e: { x: 1, y: 0 },
  se: { x: 1, y: 1 },
  s: { x: 0, y: 1 },
  sw: { x: -1, y: 1 },
  w: { x: -1, y: 0 },
};

const CURSORS = ["nwse-resize", "ns-resize", "nesw-resize", "ew-resize"] as const;

/** The cursor that shows which way a handle of a turned box goes. */
export const cursorOf = (handle: HandleName, angle: number): string => {
  const way = HANDLES.indexOf(handle) + Math.round(angle / 45);
  return CURSORS[((way % 4) + 4) % 4] ?? CURSORS[0];
};
