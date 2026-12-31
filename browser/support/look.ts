import { expect, type Page } from "@playwright/test";

/** What differs between two pictures: how many of the pixels, in %, and the box that they are in. */
export interface Difference {
  share: number;
  place: string;
}

/**
 * Compares two pictures. A pixel differs when its colour is none of those that the other picture has there or one pixel
 * beside it, nor lies between them. What the machine decides is no difference: it may put a letter on the next pixel, and
 * smooths the edge of a shape by where its layer begins. What is missing, has another colour or is two pixels off is one.
 */
export const differenceOf = (page: Page, pictures: readonly [string, string]): Promise<Difference> =>
  page.evaluate(async (both) => {
    const [one, other] = await Promise.all(
      both.map(async (png) => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
        context?.drawImage(bitmap, 0, 0);
        return context?.getImageData(0, 0, bitmap.width, bitmap.height);
      }),
    );
    if (one === undefined || other?.width !== one.width || other.height !== one.height) return { share: 100, place: "two sizes" };
    const { width, height } = one;
    const steps = [-width, 0, width].flatMap((down) => [down - 1, down, down + 1]);
    const isBeside = (at: number, [from, to]: [ImageData, ImageData]): boolean => {
      const value = from.data[at] ?? 0;
      const beside = steps.flatMap((step) => to.data[at + step * 4] ?? []);
      return value >= Math.min(...beside) - 8 && value <= Math.max(...beside) + 8;
    };
    const isOff = (at: number): boolean => Math.abs((one.data[at] ?? 0) - (other.data[at] ?? 0)) > 8 && !(isBeside(at, [one, other]) && isBeside(at, [other, one]));
    const offs = Array.from({ length: width * height }, (_, pixel) => pixel).filter((pixel) => [0, 1, 2].some((channel) => isOff(pixel * 4 + channel)));
    const [across, down] = [offs.map((pixel) => pixel % width).toSorted((a, b) => a - b), offs.map((pixel) => Math.floor(pixel / width))];
    return { share: (offs.length / (width * height)) * 100, place: `x ${String(across[0])} to ${String(across.at(-1))}, y ${String(down[0])} to ${String(down.at(-1))}` };
  }, pictures);

/** How much of a picture may differ, in %: 40 pixels, less than one letter has. */
const MOST = 0.002;

/** Expects the pictures to show the same as others, in order. */
export const expectSame = async (page: Page, { originals, others }: { originals: readonly string[]; others: readonly string[] }): Promise<void> => {
  expect(others).toHaveLength(originals.length);
  await page.goto("about:blank");
  const differences = await Promise.all(originals.map((original, at) => differenceOf(page, [original, others[at] ?? ""])));
  const said = differences.map(({ share, place }) => `${share.toFixed(4)} at ${place}`).join("; ");
  expect(Math.max(...differences.map(({ share }) => share)), `% of pixels that differ, by picture: ${said}`).toBeLessThan(MOST);
};
