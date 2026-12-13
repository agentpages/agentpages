import { writeSlide, writeTheme } from "@agentpages/deck";
import { expect, type Page, test, type TestInfo } from "@playwright/test";
import { accepted, NO_THEME, refused } from "../tests/support/deck-html.ts";
import { decks } from "../tests/support/trial-decks.ts";
import { BASE, differenceOf, drawn, photo } from "./support/deck-pictures.ts";

test.use({ viewport: { width: 1920, height: 1080 } });
test.setTimeout(60_000);

/** What every page of a deck has: the size of a slide, and the kinds of elements that HTML does not know. */
const FRAME = `html,body{margin:0}section{width:1920px;height:1080px;overflow:hidden;position:relative;isolation:isolate;box-sizing:border-box}
:where(shape){display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}line,chart,aside{display:none!important}`;

const pageOf = (sheet: string, html: string): string => `<!doctype html><meta charset="utf-8"><style>${sheet}</style>${html}`.replaceAll(/file:(?:dusk|arches)/gu, photo);

/** Authors who knew of the base look left out a reset of their own. */
const sheetOf = (html: string): string => (html.includes("box-sizing") ? FRAME : FRAME + BASE);

const storedAs = (html: string): string => {
  const { slides, contents, added } = accepted(html);
  const theme = { ...NO_THEME, ...added };
  return [writeTheme(theme), ...slides.map((slide) => writeSlide(slide, { theme, contents }))].join("\n");
};

/** A picture of each slide of a page, one after the other, kept beside the report when the test fails. */
const picturesOf = async (page: Page, { html, name, info }: { html: string; name: string; info: TestInfo }): Promise<string[]> => {
  await page.setContent(html);
  const slides = await page.locator("section").all();
  return slides.reduce<Promise<string[]>>(async (before, slide) => {
    const pictures = await before;
    await slide.scrollIntoViewIfNeeded();
    await drawn(page);
    const picture = await slide.screenshot({ path: info.outputPath(`slide-${String(pictures.length + 1)}-${name}.png`) });
    return [...pictures, picture.toString("base64")];
  }, Promise.resolve([]));
};

for (const [name, html] of decks.filter(([, deck]) => refused(deck).length === 0)) {
  test(`[DECK-3] the deck ${name} looks the same from what is stored of it`, async ({ page }, info) => {
    const originals = await picturesOf(page, { html: pageOf(sheetOf(html), html), name: "written", info });
    const stored = await picturesOf(page, { html: pageOf(FRAME + BASE, storedAs(html)), name: "stored", info });
    expect(stored).toHaveLength(originals.length);
    const differences = await Promise.all(originals.map((original, at) => differenceOf(page, [original, stored[at] ?? ""])));
    expect(Math.max(...differences), `% of pixels that differ, by slide: ${differences.map((one) => one.toFixed(3)).join(", ")}`).toBeLessThan(0.05);
  });
}
