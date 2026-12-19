import { isPinned, type SceneElement, type SlideScene } from "../scene/scene.js";
import { flowingGroup, pinnedGroup } from "./make-group.js";
import { siblingsIn } from "./order.js";
import type { SlideStep } from "./step.js";

/** The elements of a selection that can be one group: two or more that stand together. */
const groupable = (scene: SlideScene, ids: readonly string[]): SceneElement[] => {
  const [first, ...others] = siblingsIn(scene, ids);
  const elements = first?.elements.filter(({ one }) => one.kind !== "line") ?? [];
  return others.length > 0 || elements.length < 2 ? [] : elements;
};

export const canGroup = (scene: SlideScene, ids: readonly string[]): boolean => groupable(scene, ids).length > 0;

/** Puts elements into a group where they are. */
export const groupStep = (scene: SlideScene, { ids, id }: { ids: readonly string[]; id: string }): SlideStep => {
  const elements = groupable(scene, ids);
  if (elements.length === 0) return { ops: [], selects: ids };
  return { ops: (elements.some(({ look }) => isPinned(look)) ? pinnedGroup : flowingGroup)(scene, { elements, id }), selects: [id] };
};
