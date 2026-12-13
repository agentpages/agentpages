import type { Page } from "@playwright/test";

const PHOTO = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#1b2a49"/><stop offset="1" stop-color="#f2a65a"/></linearGradient></defs><rect width="1600" height="1200" fill="url(#g)"/></svg>`;

/** A picture, in place of the files that a slide names. */
export const photo = `data:image/svg+xml;base64,${Buffer.from(PHOTO).toString("base64")}`;

/** The look that the model gives an element before anything is said of it. */
export const BASE = `*{box-sizing:border-box;margin:0;padding:0}section{background:#fff}svg,img{display:block}svg{overflow:visible}a{color:inherit}table{border-collapse:collapse}pre{font-family:monospace}
ul[style*="row-gap"],ol[style*="row-gap"]{display:flex;flex-direction:column}`;

/** Waits until the browser has drawn what it scrolled to: a picture taken before has white bands. */
export const drawn = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  );

/** The share of the pixels of two pictures that differ by more than the eye sees, in %. */
export const differenceOf = (page: Page, pictures: readonly string[]): Promise<number> =>
  page.evaluate(async (both) => {
    const [one, other] = await Promise.all(
      both.map(async (png) => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
        context?.drawImage(bitmap, 0, 0);
        return context?.getImageData(0, 0, bitmap.width, bitmap.height).data;
      }),
    );
    const offs = one?.filter((value, at) => Math.abs(value - (other?.[at] ?? 0)) > 8) ?? [];
    return (offs.length / (one?.length ?? 1)) * 100;
  }, pictures);
