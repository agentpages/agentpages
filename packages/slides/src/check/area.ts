import type { SlideArea } from "../draw/path.js";

const rightOf = ({ left, width }: SlideArea): number => left + width;

const bottomOf = ({ top, height }: SlideArea): number => top + height;

const between = ([left, top]: [number, number], [right, bottom]: [number, number]): SlideArea => ({ left, top, width: right - left, height: bottom - top });

/** What two areas share. Its width or its height is 0 or less when that is nothing. */
export const shared = (one: SlideArea, other: SlideArea): SlideArea =>
  between([Math.max(one.left, other.left), Math.max(one.top, other.top)], [Math.min(rightOf(one), rightOf(other)), Math.min(bottomOf(one), bottomOf(other))]);

/** The smallest area that holds two others. */
export const joined = (one: SlideArea, other: SlideArea): SlideArea =>
  between([Math.min(one.left, other.left), Math.min(one.top, other.top)], [Math.max(rightOf(one), rightOf(other)), Math.max(bottomOf(one), bottomOf(other))]);

/** The smallest area that holds some others. Undefined when there are none. */
export const around = (areas: readonly SlideArea[]): SlideArea | undefined => {
  const [first, ...rest] = areas;
  return first && rest.reduce(joined, first);
};

/** How far an area goes past each side of another. A side that it stays within is 0 or less. */
export const pastOf = (area: SlideArea, edge: SlideArea): { left: number; top: number; right: number; bottom: number } => ({
  left: edge.left - area.left,
  top: edge.top - area.top,
  right: rightOf(area) - rightOf(edge),
  bottom: bottomOf(area) - bottomOf(edge),
});

/** The number of a length as a browser computes it, such as `12px`. */
export const pxOf = (length: string): number => Number(length.replace(/px$/u, ""));

export const sizeOf = ({ width, height }: SlideArea): number => width * height;
