import { plus } from "../../arrange/geometry/area.js";
import { type HandleName, REACHES } from "../../arrange/resize/handles.js";
import { carried, resized } from "../../arrange/resize/resize.js";
import type { SnapParts } from "../../arrange/snap/snap.js";
import { canResize } from "../scene/reach.js";
import type { SceneElement, SlideScene } from "../scene/scene.js";
import { type HandAct, looksOps } from "./act.js";
import { grabbed } from "./grab.js";
import { looksIn } from "./grow.js";
import { aroundElements, Levels } from "./levels.js";

const partsOf = (handle: HandleName): SnapParts => {
  const { x, y } = REACHES[handle];
  return { x: x === 0 ? [] : [(x + 1) / 2], y: y === 0 ? [] : [(y + 1) / 2] };
};

/** Resizes elements by a handle of the box around them. With Shift they keep their ratio, and without Alt they go to what is near. */
export const resizeAct = (scene: SlideScene, { elements, handle }: { elements: readonly SceneElement[]; handle: HandleName }): HandAct => {
  const resizable = elements.filter(canResize);
  const all = resizable.map(({ one }) => grabbed(scene, one.id));
  const [first] = all;
  const around = all.length === 1 && first !== undefined ? first.area : { ...aroundElements(scene, resizable), angle: 0 };
  const [levels, parts] = [new Levels(scene, resizable), partsOf(handle)];
  return ({ by, shift, alt }) => {
    const isFree = alt || shift || around.angle !== 0;
    const pull = isFree ? by : plus(by, levels.pull(resized(around, { handle, by, keepsRatio: false }), parts));
    const to = resized(around, { handle, by: pull, keepsRatio: shift });
    const looks = new Map(all.flatMap((one) => looksIn(scene, { one, to: all.length === 1 ? to : carried(one.area, [around, to]) })));
    return { looks, marks: { guides: isFree ? [] : levels.guides(to, parts) }, ops: () => looksOps(looks) };
  };
};
