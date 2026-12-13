import type { ThingTarget } from "@agentpages/deck";
import { reorderOps } from "../act/reorder.js";
import { canChange, inOrder } from "../scene/reach.js";
import type { SceneElement, SlideScene } from "../scene/scene.js";
import type { SlideStep } from "./step.js";

export type OrderStep = "forward" | "back" | "front" | "rear";

/** The elements of a selection that stand together, with what they stand in. */
export const siblingsIn = (scene: SlideScene, ids: readonly string[]): { parent: SceneElement | undefined; elements: SceneElement[] }[] => {
  const groups = new Map<SceneElement | undefined, SceneElement[]>();
  for (const element of inOrder(scene, ids).filter(canChange)) {
    const parent = element.around.at(-1);
    groups.set(parent, [...(groups.get(parent) ?? []), element]);
  }
  return [...groups].map(([parent, elements]) => ({ parent, elements }));
};

const endOf = (side: "start" | "end", parent: SceneElement | undefined): ThingTarget => ({ side, in: parent?.one.id });

const targetOf = (step: OrderStep, { all, ids, parent }: { all: readonly string[]; ids: readonly string[]; parent: SceneElement | undefined }): ThingTarget => {
  const places = ids.map((id) => all.indexOf(id));
  const beside = step === "forward" ? all.find((id, at) => at > Math.max(...places)) : all.findLast((id, at) => at < Math.min(...places));
  if (step === "front" || (step === "forward" && beside === undefined)) return endOf("end", parent);
  return step === "rear" || beside === undefined ? endOf("start", parent) : { side: step === "forward" ? "after" : "before", of: beside };
};

/** Paints elements over or under others of what they stand in: one step further, or all the way. */
export const orderStep = (scene: SlideScene, { ids, step }: { ids: readonly string[]; step: OrderStep }): SlideStep => ({
  ops: siblingsIn(scene, ids).flatMap(({ parent, elements }) => {
    const [all, moved] = [scene.within(parent).map(({ id }) => id), elements.map(({ one }) => one.id)];
    return reorderOps(all, { ids: moved, at: targetOf(step, { all, ids: moved, parent }) });
  }),
  selects: ids,
});
