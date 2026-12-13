import type { Area, Point } from "../geometry/area.js";
import { type GuideLine, guidesOf, snapBy, type SnapParts } from "./snap.js";

/** How near something comes to a guide on the screen before it goes there, in px. */
const PULL = 6;

/** What a box can be level with. */
export class Levels {
  readonly #targets: readonly Area[];
  readonly #within: number;

  /** `scale` is how many px of the screen one of the drawing is. */
  constructor(targets: readonly Area[], scale: number) {
    this.#targets = targets;
    this.#within = PULL / scale;
  }

  /** How far to move a box so that it is level with what is near. */
  pull(area: Area, parts: SnapParts): Point {
    return snapBy(area, { targets: this.#targets, parts, within: this.#within });
  }

  guides(area: Area, parts: SnapParts): GuideLine[] {
    return guidesOf(area, { targets: this.#targets, parts });
  }
}
