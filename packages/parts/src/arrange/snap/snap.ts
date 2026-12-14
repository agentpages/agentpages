import type { Area, Point } from "../geometry/area.js";

/** A line that shows what something is level with. */
export interface GuideLine {
  /** Which axis its place is on: a line at an `x` goes down. */
  axis: "x" | "y";
  at: number;
  from: number;
  to: number;
}

/** The parts of a box that may snap on each axis: 0 is its left or top, 1 its right or bottom. */
export type SnapParts = Readonly<Record<"x" | "y", readonly number[]>>;

const EVERY = [0, 0.5, 1];

export const ALL_PARTS: SnapParts = { x: EVERY, y: EVERY };

interface Span {
  start: number;
  size: number;
}

const spanOn: Readonly<Record<"x" | "y", (area: Area) => Span>> = {
  x: ({ left, width }) => ({ start: left, size: width }),
  y: ({ top, height }) => ({ start: top, size: height }),
};

const placesOn = ({ start, size }: Span, parts: readonly number[]): number[] => parts.map((part) => start + size * part);

/** The shortest way from some places to others, when one is near enough. */
const pullTo = (places: readonly number[], { others, within }: { others: readonly number[]; within: number }): number | undefined => {
  const ways = places.flatMap((place) => others.map((other) => other - place)).filter((way) => Math.abs(way) <= within);
  return ways.toSorted((one, other) => Math.abs(one) - Math.abs(other))[0];
};

/** How near two places are that count as one: what a box is measured as has fractions. */
const SAME = 0.25;

const guidesOn = (axis: "x" | "y", { area, targets, parts }: { area: Area; targets: readonly Area[]; parts: readonly number[] }): GuideLine[] => {
  const across = axis === "x" ? "y" : "x";
  return placesOn(spanOn[axis](area), parts).flatMap((at) => {
    const level = targets.filter((target) => placesOn(spanOn[axis](target), EVERY).some((place) => Math.abs(place - at) < SAME));
    if (level.length === 0) return [];
    const spans = [...level, area].map(spanOn[across]);
    return [{ axis, at, from: Math.min(...spans.map(({ start }) => start)), to: Math.max(...spans.map(({ start, size }) => start + size)) }];
  });
};

export interface Snapping {
  /** What to be level with: the sides and the middles of these. */
  targets: readonly Area[];
  parts: SnapParts;
  /** How near is near enough. */
  within: number;
}

/** How far to move a box so that it is level with what is near. */
export const snapBy = (area: Area, { targets, parts, within }: Snapping): Point => {
  const on = (axis: "x" | "y"): number =>
    pullTo(placesOn(spanOn[axis](area), parts[axis]), { others: targets.flatMap((target) => placesOn(spanOn[axis](target), EVERY)), within }) ?? 0;
  return { x: on("x"), y: on("y") };
};

/** The lines that a box is on as it is. */
export const guidesOf = (area: Area, { targets, parts }: Pick<Snapping, "targets" | "parts">): GuideLine[] => [
  ...guidesOn("x", { area, targets, parts: parts.x }),
  ...guidesOn("y", { area, targets, parts: parts.y }),
];
