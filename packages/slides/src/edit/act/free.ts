import type { LineEnd, ThingOp } from "@agentpages/deck";
import { movedBy, type Point, shifted } from "@agentpages/parts";
import { isPinned, type SceneElement, type SlideScene } from "../scene/scene.js";
import { type HandAct, type Lifted, looksOps, moveOp, setOp } from "./act.js";
import { changeTo, type Grabbed, grabbed } from "./grab.js";
import { pinnedOnSlide } from "./leave.js";
import { aroundElements, levelsOf } from "./levels.js";
import { liftedBy } from "./lift.js";

const endMoved = (end: LineEnd | undefined, { x, y }: Point): LineEnd | undefined => (end !== undefined && "x" in end ? { x: Math.round(end.x + x), y: Math.round(end.y + y) } : end);

/** Pins an element on the slide itself, over all that is there. */
const takeOut = (scene: SlideScene, { one, by }: { one: Grabbed; by: Point }): ThingOp[] => {
  const { id } = one.element.one;
  return [
    setOp(id, pinnedOnSlide(scene, { one, by })),
    moveOp([id], { side: "end" }),
  ];
};

/** How an element moves: what is shown of it, and what is written. */
interface Motion {
  look: Lifted;
  ops: () => readonly ThingOp[];
}

const moved = (scene: SlideScene, { one, by }: { one: Grabbed; by: Point }): Motion => {
  const { id, kind, attributes } = one.element.one;
  if (kind === "line") return { look: liftedBy(one, by), ops: () => [setOp(id, { from: endMoved(attributes.from, by), to: endMoved(attributes.to, by) })] };
  if (!isPinned(one.element.look)) return { look: liftedBy(one, by), ops: () => takeOut(scene, { one, by }) };
  const look = changeTo(one, { to: movedBy(one.area, by), parent: {} });
  return { look, ops: () => looksOps(new Map([[id, look]])) };
};

/** Moves elements to wherever they are dragged. With Shift they go straight, and without Alt to what is near. */
export const freeAct = (scene: SlideScene, elements: readonly SceneElement[]): HandAct => {
  const all = elements.map(({ one }) => grabbed(scene, one.id));
  const [around, levels] = [aroundElements(scene, elements), levelsOf(scene, elements)];
  return (now) => {
    const { by, guides } = shifted(around, { now, levels });
    const motions = all.map((one): [string, Motion] => [one.element.one.id, moved(scene, { one, by })]);
    return {
      looks: new Map(motions.map(([id, { look }]) => [id, look])),
      marks: { guides },
      ops: () => motions.flatMap(([, { ops }]) => ops()),
    };
  };
};
