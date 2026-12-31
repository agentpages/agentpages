import type { GripHandle, Point } from "@agentpages/parts";
import { NOTHING_DONE } from "../act/act.js";
import { marqueeAct } from "../act/marquee.js";
import { moveAct } from "../act/move.js";
import { resizeAct } from "../act/resize.js";
import { turnAct } from "../act/turn.js";
import { canResize, inOrder } from "../scene/reach.js";
import type { Begin } from "./doing.js";
import type { Under } from "./under.js";

/** Moves elements. */
export const moving = (ids: readonly string[]): Begin => (scene) => {
  const elements = inOrder(scene, ids);
  return elements.length === 0 ? undefined : moveAct(scene, elements);
};

/** Resizes or turns elements by a handle that was pressed at a point. */
export const gripping = (handle: GripHandle, { ids, from }: { ids: readonly string[]; from: Point }): Begin => (scene) => {
  const held = inOrder(scene, ids);
  const elements = held.filter(canResize);
  const [element] = elements;
  if (element === undefined) return held.length === 0 ? undefined : () => NOTHING_DONE;
  return handle === "turn" ? turnAct(scene, { element, from }) : resizeAct(scene, { elements, handle });
};

/** Draws a frame from a point that selects what it touches, beside what stays selected. */
export const framing = ({ passed }: Under, { from, beside }: { from: Point; beside: readonly string[] }): Begin => (scene) => {
  const within = passed.filter((id) => scene.has(id)).map((id) => scene.element(id)).at(-1);
  return marqueeAct(scene, { from, within, beside });
};
