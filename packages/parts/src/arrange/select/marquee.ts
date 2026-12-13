import { type Area, aroundPoints, holdsPoint, type Point, touches } from "../geometry/area.js";

/** What a frame drawn from one point to another takes in: all that it touches, but not what it was begun on. */
export const caughtBetween = ([start, end]: [Point, Point], things: ReadonlyMap<string, Area>): string[] => {
  const frame = aroundPoints([start, end]);
  return [...things].filter(([, area]) => touches(frame, area) && !holdsPoint(area, start)).map(([id]) => id);
};
