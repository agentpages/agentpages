import { ELEMENTS } from "../act/act.js";
import { canChange, inOrder } from "../scene/reach.js";
import type { SlideScene } from "../scene/scene.js";
import type { SlideStep } from "./step.js";

const isBoundTo = (end: object | undefined, ids: ReadonlySet<string>): boolean => end !== undefined && "element" in end && typeof end.element === "string" && ids.has(end.element);

/** Deletes elements, and the lines that would lead to nothing without them. */
export const deleteStep = (scene: SlideScene, ids: readonly string[]): SlideStep => {
  const elements = inOrder(scene, ids).filter(canChange);
  if (elements.length === 0) return { ops: [], selects: ids };
  const gone = new Set(elements.flatMap(({ one }) => scene.allWithin(one)));
  const loose = scene.lines().filter(({ id, attributes }) => !gone.has(id) && (isBoundTo(attributes.from, gone) || isBoundTo(attributes.to, gone)));
  return { ops: [{ op: "delete", root: ELEMENTS, ids: [...elements.map(({ one }) => one.id), ...loose.map(({ id }) => id)], force: true }], selects: [] };
};
