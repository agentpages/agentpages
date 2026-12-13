/** How much of a picture is cut off at each side, as a share of it. */
export interface Crop {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * The address of what a crop leaves of a picture, as a picture of its own. So it fills a box as any other does, in every
 * browser. It is made at once, because a canvas makes a blob only when the browser is idle, up to a second later.
 */
export const cut = async (address: string, { top, right, bottom, left }: Crop): Promise<string> => {
  const whole = new Image();
  whole.src = address;
  await whole.decode();
  const { naturalWidth, naturalHeight } = whole;
  const [width, height] = [naturalWidth * (1 - left - right), naturalHeight * (1 - top - bottom)];
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [Math.round(width), Math.round(height)];
  canvas.getContext("2d")?.drawImage(whole, naturalWidth * left, naturalHeight * top, width, height, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL();
};
