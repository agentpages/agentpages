import { type NewThing, thingOf, type ThingOp } from "@agentpages/deck";
import { movedBy } from "../../arrange/geometry/area.js";
import { ELEMENTS } from "../act/act.js";
import { changeTo, grabbed } from "../act/grab.js";
import { isPinned, type SceneElement, type SlideScene } from "../scene/scene.js";
import { APART, contentsOf, copied, createIds, idsOf, withLook } from "./copies.js";
import { siblingsIn } from "./order.js";
import type { SlideStep } from "./step.js";

const besideItself = (scene: SlideScene, { one, look }: SceneElement): NewThing => {
  if (!isPinned(look)) return thingOf(one);
  const held = grabbed(scene, one.id);
  return withLook(thingOf(one), changeTo(held, { to: movedBy(held.area, APART), parent: {} }));
};

/** Puts copies of elements over them, a little aside. A copy of what flows comes after it in the flow. */
export const duplicateStep = (scene: SlideScene, { ids, random }: { ids: readonly string[]; random: () => number }): SlideStep => {
  const newId = createIds(scene.ids, random);
  const made = siblingsIn(scene, ids).map(({ elements }) => {
    const things = elements.map((element) => besideItself(scene, element));
    return { last: String(elements.at(-1)?.one.id), clip: copied({ things, contents: contentsOf(things, scene.source.contents) }, newId) };
  });
  return {
    ops: made.map(({ last, clip }): ThingOp => ({ op: "insert", root: ELEMENTS, things: [...clip.things], at: { side: "after", of: last } })),
    contents: new Map(made.flatMap(({ clip }) => [...clip.contents])),
    selects: made.flatMap(({ clip }) => idsOf(clip.things)),
  };
};
