import { carried, type HandleName, stretched } from "@agentpages/parts";
import type { SceneElement, SlideScene } from "../scene/scene.js";
import { type HandAct, looksOps } from "./act.js";
import { type Grabbed, grabbed } from "./grab.js";
import { looksIn } from "./grow.js";
import { aroundElements, levelsOf } from "./levels.js";

/** The only one of some grabbed elements, if there is only one. */
const onlyOf = (all: readonly Grabbed[]): Grabbed | undefined => (all.length === 1 ? all[0] : undefined);

/** Resizes elements by a handle of the box around them. With Shift they keep their ratio, and without Alt they go to what is near. */
export const resizeAct = (scene: SlideScene, { elements, handle }: { elements: readonly SceneElement[]; handle: HandleName }): HandAct => {
  const all = elements.map(({ one }) => grabbed(scene, one.id));
  const around = onlyOf(all)?.area ?? { ...aroundElements(scene, elements), angle: 0 };
  const levels = levelsOf(scene, elements);
  return (now) => {
    const { to, guides } = stretched(around, { handle, now, levels });
    const looks = new Map(all.flatMap((one) => looksIn(scene, { one, to: all.length === 1 ? to : carried(one.area, [around, to]) })));
    return { looks, marks: { guides }, ops: () => looksOps(looks) };
  };
};
