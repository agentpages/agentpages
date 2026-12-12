/** How much of a picture is cut off at each side, as a share of it. */
export interface Crop {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const blobOf = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) reject(new Error("The picture is too large to crop."));
      else resolve(blob);
    });
  });

/** What a crop leaves of a picture, as a picture of its own. So it fills a box as any other does, in every browser. */
export const cut = async (address: string, { top, right, bottom, left }: Crop): Promise<Blob> => {
  const whole = new Image();
  whole.src = address;
  await whole.decode();
  const { naturalWidth, naturalHeight } = whole;
  const [width, height] = [naturalWidth * (1 - left - right), naturalHeight * (1 - top - bottom)];
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [Math.round(width), Math.round(height)];
  canvas.getContext("2d")?.drawImage(whole, naturalWidth * left, naturalHeight * top, width, height, 0, 0, canvas.width, canvas.height);
  return blobOf(canvas);
};
