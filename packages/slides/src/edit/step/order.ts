import { type OrderStep, reordering, steppedTo } from "@agentpages/deck";
import { ELEMENTS } from "../act/act.js";
import { canChange, inOrder } from "../scene/reach.js";
import type { SceneElement, SlideScene } from "../scene/scene.js";
import type { SlideStep } from "./step.js";

/** The elements of a selection that stand together, with what they stand in. */
export const siblingsIn = (scene: SlideScene, ids: readonly string[]): { parent: SceneElement | undefined; elements: SceneElement[] }[] => {
  const groups = new Map<SceneElement | undefined, SceneElement[]>();
  for (const element of inOrder(scene, ids).filter(canChange)) {
    const parent = element.around.at(-1);
    groups.set(parent, [...(groups.get(parent) ?? []), element]);
  }
  return [...groups].map(([parent, elements]) => ({ parent, elements }));
};

/** Paints elements over or under others of what they stand in: one step further, or all the way. */
export const orderStep = (scene: SlideScene, { ids, step }: { ids: readonly string[]; step: OrderStep }): SlideStep => ({
  ops: siblingsIn(scene, ids).flatMap(({ parent, elements }) => {
    const [all, moved] = [scene.within(parent).map(({ id }) => id), elements.map(({ one }) => one.id)];
    return reordering(all, { root: ELEMENTS, ids: moved, at: steppedTo(step, { all, ids: moved, parent: parent?.one.id }) });
  }),
  selects: ids,
});
