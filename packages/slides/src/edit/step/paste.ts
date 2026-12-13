import { type NewThing, thingOf } from "@agentpages/deck";
import type { Point } from "../../arrange/geometry/area.js";
import { ELEMENTS } from "../act/act.js";
import { grabbed } from "../act/grab.js";
import { pinnedOnSlide } from "../act/leave.js";
import { lengthOf, px } from "../scene/length.js";
import { inOrder } from "../scene/reach.js";
import type { SlideScene } from "../scene/scene.js";
import { APART, type Clip, contentsOf, copied, createIds, idsOf, withLook } from "./copies.js";
import type { SlideStep } from "./step.js";

/** Elements as they are put on the clipboard: each pinned where it shows, with the look that it has there. */
export const clipOf = (scene: SlideScene, ids: readonly string[]): Clip => {
  const things = inOrder(scene, ids).map((element) => {
    const thing = thingOf(element.one);
    return element.one.kind === "line" ? thing : withLook(thing, pinnedOnSlide(scene, { one: grabbed(scene, element.one.id), by: { x: 0, y: 0 } }));
  });
  return { things, contents: contentsOf(things, scene.source.contents) };
};

const placeOf = ({ set = {} }: NewThing): Point | undefined =>
  typeof set.left === "string" && typeof set.top === "string" ? { x: lengthOf(set.left), y: lengthOf(set.top) } : undefined;

const movedThing = (thing: NewThing, { x, y }: Point): NewThing => {
  const at = placeOf(thing);
  return at === undefined ? thing : withLook(thing, { left: px(at.x + x), top: px(at.y + y) });
};

/** The things so far aside that none of them lies just over an element of the slide. */
const clearOf = (scene: SlideScene, things: readonly NewThing[]): readonly NewThing[] => {
  const taken = new Set(scene.source.slide.elements.map(({ style }) => `${String(style.left)} ${String(style.top)}`));
  const isOver = things.some(({ set = {} }) => typeof set.left === "string" && taken.has(`${set.left} ${String(set.top)}`));
  return isOver ? clearOf(scene, things.map((thing) => movedThing(thing, APART))) : things;
};

/** Puts what was copied over all that is on the slide. */
export const pasteStep = (scene: SlideScene, { clip, random }: { clip: Clip; random: () => number }): SlideStep => {
  const { things, contents } = copied(clip, createIds(scene.ids, random));
  const placed = clearOf(scene, things);
  return { ops: [{ op: "insert", root: ELEMENTS, things: [...placed], at: { side: "end" } }], contents, selects: idsOf(placed) };
};
