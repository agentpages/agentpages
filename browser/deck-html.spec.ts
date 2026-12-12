import { writeSlide, writeTheme } from "@agentpages/deck";
import { expect, type Page, test, type TestInfo } from "@playwright/test";
import { accepted, decks, NO_THEME, refused } from "../tests/support/deck-html.ts";

test.use({ viewport: { width: 1920, height: 1080 } });
test.setTimeout(60_000);

const PHOTO = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#1b2a49"/><stop offset="1" stop-color="#f2a65a"/></linearGradient></defs><rect width="1600" height="1200" fill="url(#g)"/></svg>`;

const photo = `data:image/svg+xml;base64,${Buffer.from(PHOTO).toString("base64")}`;

/** What every page of a deck has: the size of a slide, and the kinds of elements that HTML does not know. */
const FRAME = `html,body{margin:0}section{width:1920px;height:1080px;overflow:hidden;position:relative;box-sizing:border-box}
:where(shape){display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}line,chart,aside{display:none!important}`;

/** The look that the model gives an element before anything is said of it. */
const BASE = `*{box-sizing:border-box;margin:0;padding:0}section{background:#fff}svg,img{display:block}svg{overflow:visible}a{color:inherit}table{border-collapse:collapse}pre{font-family:monospace}
ul[style*="row-gap"],ol[style*="row-gap"]{display:flex;flex-direction:column}`;

const pageOf = (sheet: string, html: string): string => `<!doctype html><meta charset="utf-8"><style>${sheet}</style>${html}`.replaceAll(/file:(?:dusk|arches)/gu, photo);

/** Authors who knew of the base look left out a reset of their own. */
const sheetOf = (html: string): string => (html.includes("box-sizing") ? FRAME : FRAME + BASE);

const storedAs = (html: string): string => {
  const { slides, contents, added } = accepted(html);
  const theme = { ...NO_THEME, ...added };
  return [writeTheme(theme), ...slides.map((slide) => writeSlide(slide, { theme, contents }))].join("\n");
};

/** A picture of each slide of a page, kept beside the report when the test fails. */
const picturesOf = async (page: Page, { html, name, info }: { html: string; name: string; info: TestInfo }): Promise<string[]> => {
  await page.setContent(html);
  const slides = await page.locator("section").all();
  const pictures = await Promise.all(slides.map((slide, at) => slide.screenshot({ path: info.outputPath(`slide-${String(at + 1)}-${name}.png`) })));
  return pictures.map((picture) => picture.toString("base64"));
};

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

for (const [name, html] of decks.filter(([, deck]) => refused(deck).length === 0)) {
  test(`[DECK-3] the deck ${name} looks the same from what is stored of it`, async ({ page }, info) => {
    const originals = await picturesOf(page, { html: pageOf(sheetOf(html), html), name: "written", info });
    const stored = await picturesOf(page, { html: pageOf(FRAME + BASE, storedAs(html)), name: "stored", info });
    expect(stored).toHaveLength(originals.length);
    const differences = await Promise.all(originals.map((original, at) => differenceOf(page, [original, stored[at] ?? ""])));
    expect(Math.max(...differences), `% of pixels that differ, by slide: ${differences.map((one) => one.toFixed(3)).join(", ")}`).toBeLessThan(0.05);
  });
}
