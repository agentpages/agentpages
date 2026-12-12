import { expect, type Page, type TestInfo } from "@playwright/test";
import { refused } from "../../tests/support/deck-html.ts";
import { decks } from "../../tests/support/trial-decks.ts";
import { PHOTO } from "./deck.ts";

/** The decks of the trial that can be stored, by name. */
export const STORED = decks.filter(([, html]) => refused(html).length === 0);

const photo = `data:${PHOTO.mimeType};base64,${PHOTO.blob}`;

/** What every page of a deck has: the size of a slide, and the kinds of elements that HTML does not know. */
export const FRAME = `html,body{margin:0}section{width:1920px;height:1080px;overflow:hidden;position:relative;box-sizing:border-box}
:where(shape){display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}line,chart,aside{display:none!important}`;

/** The look that the model gives an element before anything is said of it. */
export const BASE = `*{box-sizing:border-box;margin:0;padding:0}section{background:#fff}svg,img{display:block}svg{overflow:visible}a{color:inherit}table{border-collapse:collapse}pre{font-family:monospace}
ul[style*="row-gap"],ol[style*="row-gap"]{display:flex;flex-direction:column}`;

export const pageOf = (sheet: string, html: string): string => `<!doctype html><meta charset="utf-8"><style>${sheet}</style>${html}`.replaceAll(/file:(?:dusk|arches)/gu, photo);

/** Authors who knew of the base look left out a reset of their own. */
const sheetOf = (html: string): string => (html.includes("box-sizing") ? FRAME : FRAME + BASE);

/** A picture of each slide of a page, kept beside the report when the test fails. */
export const picturesOf = async (page: Page, { html, name, info }: { html: string; name: string; info: TestInfo }): Promise<string[]> => {
  await page.goto("about:blank");
  await page.setContent(html);
  const slides = await page.locator("section").all();
  const pictures = await Promise.all(slides.map((slide, at) => slide.screenshot({ path: info.outputPath(`slide-${String(at + 1)}-${name}.png`) })));
  return pictures.map((picture) => picture.toString("base64"));
};

/** The pictures of the slides of a deck as a browser shows the HTML that they were written in. */
export const originalsOf = (page: Page, { html, info }: { html: string; info: TestInfo }): Promise<string[]> => picturesOf(page, { html: pageOf(sheetOf(html), html), name: "written", info });

/** The share of the pixels of two pictures that differ by more than the eye sees, in %. */
const differenceOf = (page: Page, pictures: readonly string[]): Promise<number> =>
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

/** Expects the pictures of some slides to show the same as others, in order. */
export const expectSame = async (page: Page, { originals, others }: { originals: readonly string[]; others: readonly string[] }): Promise<void> => {
  expect(others).toHaveLength(originals.length);
  await page.goto("about:blank");
  const differences = await Promise.all(originals.map((original, at) => differenceOf(page, [original, others[at] ?? ""])));
  expect(Math.max(...differences), `% of pixels that differ, by slide: ${differences.map((one) => one.toFixed(3)).join(", ")}`).toBeLessThan(0.05);
};
