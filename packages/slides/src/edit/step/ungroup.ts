import type { Style, ThingOp } from "@agentpages/deck";
import { ELEMENTS, moveOp, setOp } from "../act/act.js";
import { grabbed, pinnedIn } from "../act/grab.js";
import { keptOnLeaving } from "../act/leave.js";
import { standingOn } from "../scene/ground.js";
import { canChange, inOrder } from "../scene/reach.js";
import { isPinned, type SceneElement, type SlideScene } from "../scene/scene.js";
import type { SlideStep } from "./step.js";

const groupsIn = (scene: SlideScene, ids: readonly string[]): SceneElement[] => inOrder(scene, ids).filter((element) => canChange(element) && element.one.kind === "group" && element.one.children.length > 0);

export const canUngroup = (scene: SlideScene, ids: readonly string[]): boolean => groupsIn(scene, ids).length > 0;

/** What an element looks like once the group around it is gone: the same, where it was. */
const lookWithout = (scene: SlideScene, { element, group }: { element: SceneElement; group: SceneElement }): Style => {
  const isStill = !isPinned(element.look) && !isPinned(group.look);
  const one = grabbed(scene, element.one.id);
  return { ...keptOnLeaving(element, [group]), ...(!isStill && element.one.kind !== "line" && pinnedIn(one, standingOn(scene.groundOf(group), one.area))) };
};

/** Takes groups away and leaves what they hold where it is. */
export const ungroupStep = (scene: SlideScene, ids: readonly string[]): SlideStep => {
  const groups = groupsIn(scene, ids).map((group) => ({ group, elements: group.one.children.map(({ id }) => scene.element(id)) }));
  const freed = new Set(groups.map(({ group }) => group.one.id));
  return {
    ops: groups.flatMap(({ group, elements }): ThingOp[] => [
      ...elements.map((element) => setOp(element.one.id, lookWithout(scene, { element, group }))),
      moveOp(elements.map(({ one }) => one.id), { side: "before", of: group.one.id }),
      { op: "delete", root: ELEMENTS, ids: [group.one.id], force: true },
    ]),
    selects: [...ids.filter((id) => !freed.has(id)), ...groups.flatMap(({ elements }) => elements.map(({ one }) => one.id))],
  };
};
