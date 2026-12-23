import { canChange } from "../scene/reach.js";
import type { OrderStep } from "@agentpages/deck";
import type { SlideScene } from "../scene/scene.js";
import { deleteStep } from "../step/delete.js";
import { duplicateStep } from "../step/duplicate.js";
import { canGroup, groupStep } from "../step/group.js";
import { orderStep } from "../step/order.js";
import type { SlideStep } from "../step/step.js";
import { canUngroup, ungroupStep } from "../step/ungroup.js";

/** What can be done to a selection. */
export type SelectionCommand = OrderStep | "group" | "ungroup" | "duplicate" | "delete";

interface Asked {
  scene: SlideScene;
  ids: readonly string[];
  newId: () => string;
}

interface CommandRule {
  applies: (asked: Omit<Asked, "newId">) => boolean;
  step: (asked: Asked) => SlideStep;
  /** What was done, in words. */
  done: string;
}

const isAnyFree = ({ scene, ids }: Omit<Asked, "newId">): boolean => ids.some((id) => canChange(scene.element(id)));

const ordering = (step: OrderStep, done: string): CommandRule => ({ applies: isAnyFree, step: ({ scene, ids }) => orderStep(scene, { ids, step }), done });

export const COMMANDS: Readonly<Record<SelectionCommand, CommandRule>> = {
  forward: ordering("forward", "Moved forward"),
  back: ordering("back", "Moved back"),
  front: ordering("front", "Moved to the front"),
  rear: ordering("rear", "Moved to the back"),
  group: { applies: ({ scene, ids }) => canGroup(scene, ids), step: ({ scene, ids, newId }) => groupStep(scene, { ids, id: newId() }), done: "Grouped" },
  ungroup: { applies: ({ scene, ids }) => canUngroup(scene, ids), step: ({ scene, ids }) => ungroupStep(scene, ids), done: "Ungrouped" },
  duplicate: { applies: isAnyFree, step: ({ scene, ids, newId }) => duplicateStep(scene, { ids, newId }), done: "Duplicated" },
  delete: { applies: isAnyFree, step: ({ scene, ids }) => deleteStep(scene, ids), done: "Deleted" },
};
