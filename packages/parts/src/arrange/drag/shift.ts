import { type Area, movedBy, plus, type Point } from "../geometry/area.js";
import type { HandNow } from "../gesture/hand.js";
import type { Levels } from "../snap/levels.js";
import { ALL_PARTS, type GuideLine, type SnapParts } from "../snap/snap.js";

/** The axis along which something went further. */
const axisOf = ({ x, y }: Point): "x" | "y" => (Math.abs(x) >= Math.abs(y) ? "x" : "y");

/** What snaps of something that goes along one axis, or along both. */
const partsOn = (axis: "x" | "y" | undefined): SnapParts => ({
  x: ALL_PARTS.x.filter(() => axis !== "y"),
  y: ALL_PARTS.y.filter(() => axis !== "x"),
});

/** How far a drag moves a box, and the guides it is then on. With Shift it goes straight, and without Alt to what is near. */
export const shifted = (area: Area, { now: { by: { x, y }, shift, alt }, levels }: { now: HandNow; levels: Levels }): { by: Point; guides: GuideLine[] } => {
  const axis = shift ? axisOf({ x, y }) : undefined;
  const parts = partsOn(axis);
  const asked = { x: axis === "y" ? 0 : x, y: axis === "x" ? 0 : y };
  if (alt) return { by: asked, guides: [] };
  const by = plus(asked, levels.pull(movedBy(area, asked), parts));
  return { by, guides: levels.guides(movedBy(area, by), parts) };
};
