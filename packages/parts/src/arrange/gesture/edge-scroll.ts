import type { Cancel } from "@agentpages/protocol";
import type { Point } from "../geometry/area.js";

/** How near an edge a pointer scrolls, and how fast at most, in px and px a picture. */
const [NEAR, FASTEST] = [48, 14];

const speedAt = (place: number, [start, end]: [number, number]): number => {
  const before = Math.max(0, NEAR - (place - start));
  const after = Math.max(0, NEAR - (end - place));
  return (Math.min(after, NEAR) - Math.min(before, NEAR)) * (FASTEST / NEAR);
};

/** Scrolls something while a pointer is near an edge of it. `scrolled` is called each time that it went on. */
export const scrollAtEdges = (element: HTMLElement, { at, scrolled }: { at: () => Point; scrolled: () => void }): Cancel => {
  let frame = 0;
  const step = (): void => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    const { x, y } = at();
    const before = [element.scrollLeft, element.scrollTop];
    element.scrollBy(speedAt(x, [left, right]), speedAt(y, [top, bottom]));
    if (element.scrollLeft !== before[0] || element.scrollTop !== before[1]) scrolled();
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return () => {
    cancelAnimationFrame(frame);
  };
};
