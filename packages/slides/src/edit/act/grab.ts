import type { Style } from "@agentpages/deck";
import type { TurnedArea } from "../../arrange/geometry/turn.js";
import { type Ground, standingOn } from "../scene/ground.js";
import { lengthOf, px } from "../scene/length.js";
import type { SceneElement, SlideScene } from "../scene/scene.js";
import { isSet, joined } from "./look.js";

/** An element as it was when a person took hold of it. */
export interface Grabbed {
  element: SceneElement;
  /** Where it shows. */
  area: TurnedArea;
  /** Its own box, which is not where it shows when it is a group without a size. */
  box: TurnedArea;
  ground: Ground;
  isHollow: boolean;
}

export const grabbed = (scene: SlideScene, id: string): Grabbed => {
  const element = scene.element(id);
  return { element, area: scene.areaOf(id), box: scene.boxOf(id), ground: scene.groundOf(element), isHollow: scene.isHollow(id) };
};

const AXES = [
  { start: "left", end: "right", size: "width" },
  { start: "top", end: "bottom", size: "height" },
] as const;

/** A change of less than this is one that only measuring made. */
const STILL = 0.01;

const isOther = (one: number, other: number): boolean => Math.abs(one - other) > STILL;

/** What to write so that a pinned element begins elsewhere. One that was held at both sides keeps its size. */
const placeChange = ({ element: { look }, area, box, ground }: Grabbed, to: TurnedArea): Style => {
  const [was, now, own] = [standingOn(ground, area), standingOn(ground, to), standingOn(ground, box)];
  return joined(
    AXES.filter(({ start }) => isOther(was[start], now[start])).flatMap(({ start, end, size }) => [
      { [start]: px(own[start] + now[start] - was[start] - lengthOf(look[`margin-${start}`])) },
      isSet(look[end], "auto") ? { [end]: "auto" } : {},
      isSet(look[end], "auto") && isSet(look[start], "auto") && !isSet(look[size], "auto") ? { [size]: px(now[size]) } : {},
    ]),
  );
};

const isRow = ({ display, "flex-direction": direction = "row" }: Style): boolean => display === "flex" && direction.startsWith("row");

const isColumn = ({ display, "flex-direction": direction = "row" }: Style): boolean => display === "flex" && direction.startsWith("column");

/** What keeps an element that flows from having the size it is given along the row or the column that it is in. */
const rigid = (parent: Style, size: "width" | "height"): Style => ((size === "width" ? isRow(parent) : isColumn(parent)) ? { "flex-grow": "0", "flex-shrink": "0", "flex-basis": "auto" } : {});

const limitChange = (look: Style, size: "width" | "height"): Style => {
  if (size === "width") return isSet(look["max-width"], "none") ? { "max-width": "none" } : {};
  return isSet(look["min-height"], "0px") ? { "min-height": "0px" } : {};
};

const sizeChange = ({ element: { look }, area, isHollow }: Grabbed, { to, parent }: { to: TurnedArea; parent: Style }): Style => {
  if (isHollow) return {};
  const sizes = AXES.map(({ size }) => size).filter((size) => isOther(area[size], to[size]));
  return joined(sizes.flatMap((size) => [{ [size]: px(to[size]) }, limitChange(look, size), look.position === "absolute" ? {} : rigid(parent, size)]));
};

const turnChange = ({ element: { angleAround }, area }: Grabbed, { angle }: TurnedArea): Style => (isOther(area.angle, angle) ? { transform: `rotate(${String(Math.round(angle - angleAround))}deg)` } : {});

/** What to write so that an element stands in another box. One that flows keeps its place in the flow. */
export const changeTo = (one: Grabbed, { to, parent }: { to: TurnedArea; parent: Style }): Style => ({
  ...(one.element.look.position === "absolute" && placeChange(one, to)),
  ...sizeChange(one, { to, parent }),
  ...turnChange(one, to),
});

/** What to write so that an element is pinned in a box of what it then stands in, whatever it was before. Words are as high as they need. */
export const pinnedIn = ({ element: { look, one, angleAround }, area }: Grabbed, { left, top, width, height, angle }: TurnedArea): Style => {
  const margins = (["margin-top", "margin-right", "margin-bottom", "margin-left"] as const).filter((name) => isSet(look[name], "0px"));
  const ends = (["right", "bottom"] as const).filter((name) => isSet(look[name], "auto"));
  return {
    position: "absolute",
    left: px(left),
    top: px(top),
    width: `${String(Math.ceil(width))}px`,
    ...(one.kind !== "text" && { height: px(height) }),
    ...joined([...margins.map((name) => ({ [name]: "0px" })), ...ends.map((name) => ({ [name]: "auto" }))]),
    ...(isSet(look["z-index"], "auto") && { "z-index": "auto" }),
    ...(isOther(area.angle - angleAround, angle) && { transform: `rotate(${String(Math.round(angle))}deg)` }),
  };
};
