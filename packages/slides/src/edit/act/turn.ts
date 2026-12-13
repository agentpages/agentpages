import type { Point } from "../../arrange/geometry/area.js";
import { turned } from "../../arrange/geometry/turn.js";
import type { SceneElement, SlideScene } from "../scene/scene.js";
import { type HandAct, looksOps } from "./act.js";
import { changeTo, grabbed } from "./grab.js";

/** Turns an element about its middle. With Shift it goes in steps. */
export const turnAct = (scene: SlideScene, { element, from }: { element: SceneElement; from: Point }): HandAct => {
  const one = grabbed(scene, element.one.id);
  return ({ at, shift }) => {
    const looks = new Map([[element.one.id, changeTo(one, { to: turned(one.area, { from, to: at, isStepped: shift }), parent: {} })]]);
    return { looks, marks: {}, ops: () => looksOps(looks) };
  };
};
