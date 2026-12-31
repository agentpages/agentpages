import type { Style, ThingOp } from "@agentpages/deck";
import { aroundAll, levelArea, movedBy } from "@agentpages/parts";
import { ELEMENTS, moveOp, setOp } from "../act/act.js";
import { grabbed, pinnedIn } from "../act/grab.js";
import { standingOn } from "../scene/ground.js";
import { px } from "../scene/length.js";
import type { SceneElement, SlideScene } from "../scene/scene.js";

/** Two elements or more. */
export type Several = readonly [SceneElement, SceneElement, ...SceneElement[]];

const idsOf = (elements: readonly SceneElement[]): string[] => elements.map(({ one }) => one.id);

const lastOf = (elements: Several): SceneElement => elements.reduce((_, element) => element);

/** A pinned group around elements, each of which is pinned in it where it shows. */
export const pinnedGroup = (scene: SlideScene, { elements, id }: { elements: Several; id: string }): ThingOp[] => {
  const all = elements.map((element) => {
    const one = grabbed(scene, element.one.id);
    return { one, area: standingOn(one.ground, one.area) };
  });
  const { left, top, width, height } = aroundAll(all.map(({ area }) => levelArea(area)));
  const set: Style = { position: "absolute", left: px(left), top: px(top), width: px(width), height: px(height) };
  return [
    { op: "insert", root: ELEMENTS, things: [{ id, kind: "group", set }], at: { side: "after", of: lastOf(elements).one.id } },
    moveOp(idsOf(elements), { side: "end", in: id }),
    ...all.map(({ one, area }) => setOp(one.element.one.id, pinnedIn(one, movedBy(area, { x: -Math.round(left), y: -Math.round(top) })))),
  ];
};

const LAYOUT = ["display", "flex-direction", "row-gap", "column-gap", "align-items"] as const;

/** How much of a row elements take together. */
const shareOf = (elements: Several): Style => {
  const grow = elements.reduce((sum, { look }) => sum + Number(look["flex-grow"] ?? 0), 0);
  return grow === 0 ? {} : { "flex-grow": String(grow), "flex-basis": elements[0].look["flex-basis"] ?? "auto" };
};

const columnsOf = ({ display }: Style, count: number): Style =>
  display === "grid" ? { "grid-column": `span ${String(count)}`, "grid-template-columns": `repeat(${String(count)}, 1fr)` } : {};

/** A group in the place of elements that flow. They flow in it as they did without it. */
export const flowingGroup = (scene: SlideScene, { elements, id }: { elements: Several; id: string }): ThingOp[] => {
  const around = elements[0].around.at(-1)?.look ?? scene.look;
  const layout = Object.fromEntries(LAYOUT.flatMap((name) => (around[name] === undefined ? [] : [[name, around[name]]])));
  const set: Style = { ...layout, ...shareOf(elements), ...columnsOf(around, elements.length) };
  return [
    { op: "insert", root: ELEMENTS, things: [{ id, kind: "group", set }], at: { side: "before", of: elements[0].one.id } },
    moveOp(idsOf(elements), { side: "end", in: id }),
  ];
};
