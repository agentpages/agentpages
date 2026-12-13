import { holdsPoint } from "../../arrange/geometry/area.js";
import { canMove } from "../scene/reach.js";
import type { SceneElement, SlideScene } from "../scene/scene.js";
import { type HandAct, NOTHING_DONE } from "./act.js";
import { freeAct } from "./free.js";
import { flowAround, reflowAct } from "./reflow.js";

/** Drags elements: within the flow that they stand in, or out of it and anywhere. */
export const moveAct = (scene: SlideScene, elements: readonly SceneElement[]): HandAct => {
  const movable = elements.filter(canMove);
  if (movable.length === 0) return () => NOTHING_DONE;
  const [flow, freely] = [flowAround(scene, movable), freeAct(scene, movable)];
  if (flow === undefined) return freely;
  const inFlow = reflowAct(scene, { elements: movable, flow });
  return (now) => (holdsPoint(flow.area, now.at) ? inFlow : freely)(now);
};
