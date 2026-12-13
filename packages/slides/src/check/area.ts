import { type Area, aroundAll } from "@agentpages/parts";

const rightOf = ({ left, width }: Area): number => left + width;

const bottomOf = ({ top, height }: Area): number => top + height;

const between = ([left, top]: [number, number], [right, bottom]: [number, number]): Area => ({ left, top, width: right - left, height: bottom - top });

/** What two areas share. Its width or its height is 0 or less when that is nothing. */
export const shared = (one: Area, other: Area): Area =>
  between([Math.max(one.left, other.left), Math.max(one.top, other.top)], [Math.min(rightOf(one), rightOf(other)), Math.min(bottomOf(one), bottomOf(other))]);

/** The smallest area that holds some others. Undefined when there are none. */
export const around = (areas: readonly Area[]): Area | undefined => (areas.length === 0 ? undefined : aroundAll(areas));

/** How far an area goes past each side of another. A side that it stays within is 0 or less. */
export const pastOf = (area: Area, edge: Area): { left: number; top: number; right: number; bottom: number } => ({
  left: edge.left - area.left,
  top: edge.top - area.top,
  right: rightOf(area) - rightOf(edge),
  bottom: bottomOf(area) - bottomOf(edge),
});

/** The number of a length as a browser computes it, such as `12px`. */
export const pxOf = (length: string): number => Number(length.replace("px", ""));
