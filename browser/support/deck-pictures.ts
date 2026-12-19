import type { Locator, Page, TestInfo } from "@playwright/test";
import { refused } from "../../tests/support/deck-html.ts";
import { decks } from "../../tests/support/trial-decks.ts";
import { drawn } from "./edit.ts";
import { PHOTO as STORED_PHOTO } from "./typed-page.ts";

const PHOTO = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#1b2a49"/><stop offset="1" stop-color="#f2a65a"/></linearGradient></defs><rect width="1600" height="1200" fill="url(#g)"/></svg>`;

/** A picture, in place of the files that a slide names. */
export const photo = `data:image/svg+xml;base64,${Buffer.from(PHOTO).toString("base64")}`;

/** The look that the model gives an element before anything is said of it. */
export const BASE = `*{box-sizing:border-box;margin:0;padding:0}section{background:#fff}svg,img{display:block}svg{overflow:visible}a{color:inherit}table{border-collapse:collapse}pre{font-family:monospace}
ul[style*="row-gap"],ol[style*="row-gap"]{display:flex;flex-direction:column}`;

/** The decks of the trial that can be stored, by name. */
export const STORED = decks.filter(([, html]) => refused(html).length === 0);

/** The picture that the decks of the trial name, as the Store of the tests has it. */
const storedPhoto = `data:${STORED_PHOTO.mimeType};base64,${STORED_PHOTO.blob}`;

/** What every page of a deck has: the size of a slide, and the kinds of elements that HTML does not know. */
export const FRAME = `html,body{margin:0}section{width:1920px;height:1080px;overflow:hidden;position:relative;isolation:isolate;box-sizing:border-box}
:where(shape){display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}line,chart,aside{display:none!important}`;

export const pageOf = (sheet: string, html: string): string => `<!doctype html><meta charset="utf-8"><style>${sheet}</style>${html}`.replaceAll(/file:(?:dusk|arches)/gu, storedPhoto);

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
