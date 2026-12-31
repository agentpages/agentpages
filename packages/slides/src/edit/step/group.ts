import { isPinned, type SceneElement, type SlideScene } from "../scene/scene.js";
import { flowingGroup, pinnedGroup, type Several } from "./make-group.js";
import { siblingsIn } from "./order.js";
import type { SlideStep } from "./step.js";

const several = ([one, two, ...rest]: readonly SceneElement[]): Several | undefined => (one && two ? [one, two, ...rest] : undefined);

/** The elements of a selection that can be one group: two or more that stand together. */
const groupable = (scene: SlideScene, ids: readonly string[]): Several | undefined => {
  const [first, ...others] = siblingsIn(scene, ids);
  return others.length > 0 ? undefined : several(first?.elements.filter(({ one }) => one.kind !== "line") ?? []);
};

export const canGroup = (scene: SlideScene, ids: readonly string[]): boolean => groupable(scene, ids) !== undefined;

/** Puts elements into a group where they are. */
export const groupStep = (scene: SlideScene, { ids, id }: { ids: readonly string[]; id: string }): SlideStep => {
  const elements = groupable(scene, ids);
  if (elements === undefined) return { ops: [], selects: ids };
  return { ops: (elements.some(({ look }) => isPinned(look)) ? pinnedGroup : flowingGroup)(scene, { elements, id }), selects: [id] };
};
