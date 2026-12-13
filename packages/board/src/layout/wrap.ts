import type { BoardBox } from "@agentpages/protocol";
import { SPACE } from "./arrange.js";

/** What a person sees at once at 100%. */
const SCREEN = { w: 1920, h: 1080 };

const GROWTH = 1.25;

/** Puts boxes in rows of at most a width, and gives the height of them all. */
const inRows = (boxes: readonly BoardBox[], width: number): number => {
  let [x, y, height] = [0, 0, 0];
  for (const box of boxes) {
    if (x + box.w > width) [x, y, height] = [0, y + height + SPACE, 0];
    [box.x, box.y] = [x, y];
    x += box.w + SPACE;
    height = Math.max(height, box.h);
  }
  return y + height;
};

/** Puts boxes in rows that wrap, in order: on one screen when they fit, and else in about the shape of one. */
export const wrapped = (boxes: readonly BoardBox[]): void => {
  let width = SCREEN.w;
  while (inRows(boxes, width) > (width * SCREEN.h) / SCREEN.w) width *= GROWTH;
};
