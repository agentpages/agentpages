import { aroundPoints, type Point } from "../../arrange/geometry/area.js";
import { levelArea } from "../../arrange/geometry/turn.js";
import { caughtBetween } from "../../arrange/select/marquee.js";
import { canChange } from "../scene/reach.js";
import type { SceneElement, SlideScene } from "../scene/scene.js";
import type { HandAct } from "./act.js";

interface MarqueeStart {
  from: Point;
  /** What was clicked through: the frame takes in what stands there. */
  within: SceneElement | undefined;
  /** What stays selected. */
  beside: readonly string[];
}

/** Selects what a frame touches that is drawn over the slide. */
export const marqueeAct = (scene: SlideScene, { from, within, beside }: MarqueeStart): HandAct => {
  const things = new Map(scene.within(within).filter(({ id }) => canChange(scene.element(id))).map(({ id }) => [id, levelArea(scene.areaOf(id))]));
  return ({ at }) => ({
    looks: new Map(),
    marks: { marquee: [aroundPoints([from, at])] },
    ops: () => [],
    selects: [...new Set([...beside, ...caughtBetween([from, at], things)])],
  });
};
