import { expect, type Page, test } from "@playwright/test";
import { differenceOf } from "./support/deck-pictures.ts";

test.use({ viewport: { width: 600, height: 300 } });

const WORDS = '<p style="position:absolute;margin:0;left:40px;top:40px;font:40px serif;color:#222">Plan of the year</p>';

const pictureOf = async (page: Page, html: string): Promise<string> => {
  await page.setContent(`<!doctype html><body style="margin:0;background:#fff">${html}`);
  return (await page.screenshot()).toString("base64");
};

/** What the edges of the same words may come to, in %: 7 pixels. */
const LEAST = 0.004;

/** What a change that a person can see comes to at least, in %: 18 pixels. */
const LIMIT = 0.01;

/** What differs, in %, when something is done to some words on a page. */
const changedBy = async (page: Page, change: (html: string) => string): Promise<number> => {
  const { share } = await differenceOf(page, [await pictureOf(page, WORDS), await pictureOf(page, change(WORDS))]);
  return share;
};

const SAME: Record<string, (html: string) => string> = {
  "stand a pixel beside": (html) => html.replace("left:40px", "left:41px"),
  "begin between two pixels of a line": (html) => html.replace("left:40px", "left:40.5px"),
  "are in a layer of their own": (html) => html.replace("margin:0", "margin:0;will-change:transform"),
};

for (const [name, change] of Object.entries(SAME)) {
  test(`[DECK-25] words that ${name} look the same`, async ({ page }) => {
    expect(await changedBy(page, change)).toBeLessThan(LEAST);
  });
}

const OTHER: Record<string, (html: string) => string> = {
  "stand three pixels beside": (html) => html.replace("left:40px", "left:43px"),
  "are a little larger": (html) => html.replace("font:40px", "font:41px"),
  "have another colour": (html) => html.replace("#222", "#533"),
  "have another font": (html) => html.replace("serif", "monospace"),
  "lack a letter": (html) => html.replace("year", "yea"),
  "are not there": () => "",
  "have a thin line under them": (html) => `${html}<hr style="position:absolute;left:40px;top:100px;width:60px;height:1px;border:0;margin:0;background:#aaa">`,
};

for (const [name, change] of Object.entries(OTHER)) {
  test(`[DECK-25] words that ${name} look different`, async ({ page }) => {
    expect(await changedBy(page, change)).toBeGreaterThan(LIMIT);
  });
}
