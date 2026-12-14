import type { Point } from "../geometry/area.js";

/** Where a pointer is in a drawing, how far it came, and what is held with it. */
export interface HandNow {
  at: Point;
  by: Point;
  shift: boolean;
  alt: boolean;
}
