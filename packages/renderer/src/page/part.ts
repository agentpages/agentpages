import { MAX_PART_SCALE, type RenderCrop } from "@agentpages/protocol";

/** A rectangle of a window, in pixels of CSS. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A rectangle of a window to take a picture of, and how many times its size. */
export interface Clip extends Box {
  scale: number;
}

const WHOLE: RenderCrop = { x: 0, y: 0, width: 1, height: 1 };

/** The length of an edge that ends at the end of its block. It is never nothing. */
const within = (length: number, { from, share }: { from: number; share: number }): number => Math.max(1, Math.min(share, 1 - from) * length);

const cropped = ({ x, y, width, height }: Box, crop: RenderCrop): Box => ({
  x: x + crop.x * width,
  y: y + crop.y * height,
  width: within(width, { from: crop.x, share: crop.width }),
  height: within(height, { from: crop.y, share: crop.height }),
});

/** What to take a picture of to show a block, or a part of it, as large as fits in a window. */
export const clipOf = (box: Box, { crop = WHOLE, window }: { crop?: RenderCrop | undefined; window: Pick<Box, "width" | "height"> }): Clip => {
  const shown = cropped(box, crop);
  return { ...shown, scale: Math.min(MAX_PART_SCALE, window.width / shown.width, window.height / shown.height) };
};
