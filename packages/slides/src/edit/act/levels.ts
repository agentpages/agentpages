import { type Area, aroundAll, type Point } from "../../arrange/geometry/area.js";
import { levelArea } from "../../arrange/geometry/turn.js";
import { type GuideLine, guidesOf, snapBy, type SnapParts } from "../../arrange/snap/snap.js";
import type { SceneElement, SlideScene } from "../scene/scene.js";

/** How near something comes to a guide on the screen before it goes there, in px. */
const PULL = 6;

/** What elements can be level with: the slide, its margins, what they stand in, and what stands beside them. */
export class Levels {
  readonly #targets: readonly Area[];
  readonly #within: number;

  constructor(scene: SlideScene, moving: readonly SceneElement[]) {
    const ids = new Set(moving.map(({ one }) => one.id));
    const parent = moving[0]?.around.at(-1);
    const beside = scene.within(parent).filter(({ id, kind }) => !ids.has(id) && kind !== "line");
    const near = [...(parent === undefined ? [] : [parent.one]), ...beside];
    this.#targets = [scene.canvas, scene.inner, ...near.map(({ id }) => levelArea(scene.areaOf(id)))];
    this.#within = PULL / scene.layout().scale;
  }

  /** How far to move a box so that it is level with what is near. */
  pull(area: Area, parts: SnapParts): Point {
    return snapBy(area, { targets: this.#targets, parts, within: this.#within });
  }

  guides(area: Area, parts: SnapParts): GuideLine[] {
    return guidesOf(area, { targets: this.#targets, parts });
  }
}

/** The level box around some elements. */
export const aroundElements = (scene: SlideScene, elements: readonly SceneElement[]): Area => aroundAll(elements.map(({ one }) => levelArea(scene.areaOf(one.id))));
