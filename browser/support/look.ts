import { expect, type Locator, type Page, type TestInfo } from "@playwright/test";
import { refused } from "../../tests/support/deck-html.ts";
import { decks } from "../../tests/support/trial-decks.ts";
import { BASE, differenceOf, drawn } from "./deck-pictures.ts";
import { PHOTO } from "./typed-page.ts";

/** The decks of the trial that can be stored, by name. */
export const STORED = decks.filter(([, html]) => refused(html).length === 0);

/** The picture that the decks of the trial name, as the Store of the tests has it. */
const photo = `data:${PHOTO.mimeType};base64,${PHOTO.blob}`;

/** What every page of a deck has: the size of a slide, and the kinds of elements that HTML does not know. */
export const FRAME = `html,body{margin:0}section{width:1920px;height:1080px;overflow:hidden;position:relative;isolation:isolate;box-sizing:border-box}
:where(shape){display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}line,chart,aside{display:none!important}`;

export const pageOf = (sheet: string, html: string): string => `<!doctype html><meta charset="utf-8"><style>${sheet}</style>${html}`.replaceAll(/file:(?:dusk|arches)/gu, photo);

/** Authors who knew of the base look left out a reset of their own. */
const sheetOf = (html: string): string => (html.includes("box-sizing") ? FRAME : FRAME + BASE);

/** Takes the names from the drawings of a slide. Another slide may use the same, and in one page it would get what the first slide named. */
const withoutNames = (slide: Locator): Promise<void> =>
  slide.locator("svg [id]").evaluateAll((named) => { for (const one of named) one.removeAttribute("id"); });

/** A picture of each slide of a page, one after the other, kept beside the report when the test fails. */
export const picturesOf = async (page: Page, { html, name, info }: { html: string; name: string; info: TestInfo }): Promise<string[]> => {
  await page.goto("about:blank");
  await page.setContent(html);
  const slides = await page.locator("section").all();
  return slides.reduce<Promise<string[]>>(async (before, slide) => {
    const pictures = await before;
    await slide.scrollIntoViewIfNeeded();
    await drawn(page);
    const picture = await slide.screenshot({ path: info.outputPath(`slide-${String(pictures.length + 1)}-${name}.png`) });
    await withoutNames(slide);
    return [...pictures, picture.toString("base64")];
  }, Promise.resolve([]));
};

/** The pictures of the slides of a deck as a browser shows the HTML that they were written in. */
export const originalsOf = (page: Page, { html, info }: { html: string; info: TestInfo }): Promise<string[]> => picturesOf(page, { html: pageOf(sheetOf(html), html), name: "written", info });

/** How much of a slide may differ, in %: 40 pixels, less than one letter has. */
const MOST = 0.002;

/** Expects the pictures of some slides to show the same as others, in order. */
export const expectSame = async (page: Page, { originals, others }: { originals: readonly string[]; others: readonly string[] }): Promise<void> => {
  expect(others).toHaveLength(originals.length);
  await page.goto("about:blank");
  const differences = await Promise.all(originals.map((original, at) => differenceOf(page, [original, others[at] ?? ""])));
  const said = differences.map(({ share, place }) => `${share.toFixed(4)} at ${place}`).join("; ");
  expect(Math.max(...differences.map(({ share }) => share)), `% of pixels that differ, by slide: ${said}`).toBeLessThan(MOST);
};
