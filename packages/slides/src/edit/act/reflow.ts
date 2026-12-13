import type { Style } from "@agentpages/deck";
import { type Area, widened } from "../../arrange/geometry/area.js";
import { levelArea } from "../../arrange/geometry/turn.js";
import { type Slot, slotAt } from "../../arrange/flow/slot.js";
import { isFlowing, type SceneElement, type SlideScene } from "../scene/scene.js";
import type { ActNow, HandAct } from "./act.js";
import { grabbed } from "./grab.js";
import { aroundElements } from "./levels.js";
import { liftedBy } from "./lift.js";
import { reorderOps } from "./reorder.js";

/** How far from a flow something is still dragged within it, in px of the slide. */
const LEEWAY = 24;

/** What follows each other in an element, or on the slide. */
export interface Flow {
  /** All that is in it, in order, and what is there beside them. */
  all: readonly string[];
  others: readonly SceneElement[];
  axis: "x" | "y";
  isReversed: boolean;
  /** Where all of it is. */
  area: Area;
}

/** How what stands in an element follows each other. */
const flowAxis = ({ display, "flex-direction": direction = "row" }: Style): Pick<Flow, "axis" | "isReversed"> => {
  if (display !== "flex") return { axis: display === "grid" ? "x" : "y", isReversed: false };
  return { axis: direction.startsWith("row") ? "x" : "y", isReversed: direction.endsWith("reverse") };
};

/** The flow that elements stand in. Undefined when they stand in none, or not all in one. */
export const flowAround = (scene: SlideScene, elements: readonly SceneElement[]): Flow | undefined => {
  const parent = elements[0]?.around.at(-1);
  if (!elements.every((element) => isFlowing(element) && element.around.at(-1) === parent)) return undefined;
  const flowing = scene.within(parent).map(({ id }) => scene.element(id)).filter(isFlowing);
  return {
    all: flowing.map(({ one }) => one.id),
    others: flowing.filter((one) => !elements.includes(one)),
    area: widened(aroundElements(scene, flowing), LEEWAY),
    ...flowAxis(parent?.look ?? scene.look),
  };
};

const sideIn = ({ isReversed }: Flow, { side }: Slot): Slot["side"] => ((side === "after") === isReversed ? "before" : "after");

/** Puts elements elsewhere in the flow that they stand in. */
export const reflowAct = (scene: SlideScene, { elements, flow }: { elements: readonly SceneElement[]; flow: Flow }): HandAct => {
  const all = elements.map(({ one }) => grabbed(scene, one.id));
  const ids = elements.map(({ one }) => one.id);
  const areas = flow.others.map(({ one }) => levelArea(scene.areaOf(one.id)));
  const gap = 4 / scene.layout().scale;
  return ({ at, by }): ActNow => {
    const slot = slotAt(at, { areas, axis: flow.axis, gap });
    const beside = slot && flow.others[slot.beside];
    return {
      looks: new Map(all.map((one) => [one.element.one.id, liftedBy(one, by)])),
      marks: { slots: slot === undefined ? [] : [slot.line] },
      ops: () => (slot === undefined || beside === undefined ? [] : reorderOps(flow.all, { ids, at: { side: sideIn(flow, slot), of: beside.one.id } })),
    };
  };
};
