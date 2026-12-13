import { carried, type HandleName, stretched } from "@agentpages/parts";
import { canResize } from "../scene/reach.js";
import type { SceneElement, SlideScene } from "../scene/scene.js";
import { type HandAct, looksOps } from "./act.js";
import { grabbed } from "./grab.js";
import { looksIn } from "./grow.js";
import { aroundElements, levelsOf } from "./levels.js";

/** Resizes elements by a handle of the box around them. With Shift they keep their ratio, and without Alt they go to what is near. */
export const resizeAct = (scene: SlideScene, { elements, handle }: { elements: readonly SceneElement[]; handle: HandleName }): HandAct => {
  const resizable = elements.filter(canResize);
  const all = resizable.map(({ one }) => grabbed(scene, one.id));
  const [first] = all;
  const around = all.length === 1 && first !== undefined ? first.area : { ...aroundElements(scene, resizable), angle: 0 };
  const levels = levelsOf(scene, resizable);
  return (now) => {
    const { to, guides } = stretched(around, { handle, now, levels });
    const looks = new Map(all.flatMap((one) => looksIn(scene, { one, to: all.length === 1 ? to : carried(one.area, [around, to]) })));
    return { looks, marks: { guides }, ops: () => looksOps(looks) };
  };
};
