import { expect, type Page, test } from "@playwright/test";
import { casesOf, unfolded } from "../tests/support/deck-cases.ts";
import { BASE, differenceOf, photo } from "./support/deck-pictures.ts";

test.use({ viewport: { width: 720, height: 420 } });

/** A small slide with room around it, for the dots of a list stand outside. */
const SHEET = `${BASE}html{padding:40px 60px;background:#fff}body{width:600px!important}section{position:relative;isolation:isolate;width:600px;height:200px;background:none}
:where(shape){display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}line,chart,section>aside:not([class]){display:none!important}`;

const pictureOf = async (page: Page, html: string): Promise<string> => {
  await page.setContent(`<!doctype html><style>${SHEET}</style>${html.replaceAll(/file:(?:dusk|arches)|(?<=src=")dusk/gu, photo)}`);
  return (await page.screenshot()).toString("base64");
};

/** How much of a picture may differ, in %. The `Rough:` note of the spec is about the one case that may differ by more. */
const limitOf = (html: string): number => (html.includes("url(file:dusk) right bottom / contain") ? 0.006 : 0.004);

/** What a notice says is lost, which a picture shows. */
const LOST = /^NOTICE (?:The mark of an <li>|list-style-type)/mu;

for (const [html, written] of casesOf("written").filter(([, result]) => !LOST.test(result))) {
  test(`[DECK-3] a browser shows ${html} as it shows what is stored of it`, async ({ page }) => {
    const original = await pictureOf(page, unfolded(html));
    const stored = await pictureOf(page, written.replaceAll(/^NOTICE .*$/gmu, ""));
    expect(await differenceOf(page, [original, stored]), "% of the picture that differs").toBeLessThan(limitOf(html));
  });
}
