import { writeSlide, writeTheme } from "@agentpages/deck";
import { test } from "@playwright/test";
import { accepted, NO_THEME, refused } from "../tests/support/deck-html.ts";
import { decks } from "../tests/support/trial-decks.ts";
import { BASE, expectSame, FRAME, pageOf, picturesOf, sheetOf } from "./support/look.ts";

test.use({ viewport: { width: 1920, height: 1080 } });
test.setTimeout(60_000);

const storedAs = (html: string): string => {
  const { slides, contents, added } = accepted(html);
  const theme = { ...NO_THEME, ...added };
  return [writeTheme(theme), ...slides.map((slide) => writeSlide(slide, { theme, contents }))].join("\n");
};

for (const [name, html] of decks.filter(([, deck]) => refused(deck).length === 0)) {
  test(`[DECK-3] the deck ${name} looks the same from what is stored of it`, async ({ page }, info) => {
    const originals = await picturesOf(page, { html: pageOf(sheetOf(html), html), name: "written", info });
    const others = await picturesOf(page, { html: pageOf(FRAME + BASE, storedAs(html)), name: "stored", info });
    await expectSame(page, { originals, others });
  });
}
