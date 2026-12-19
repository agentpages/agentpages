import { writeSlide, writeTheme } from "@agentpages/deck";
import { test } from "@playwright/test";
import { accepted, NO_THEME } from "../tests/support/deck-html.ts";
import { BASE } from "./support/deck-pictures.ts";
import { expectSame } from "./support/look.ts";
import { FRAME, originalsOf, pageOf, picturesOf, STORED } from "./support/deck-pictures.ts";

test.use({ viewport: { width: 1920, height: 1080 } });
test.setTimeout(60_000);

const storedAs = (html: string): string => {
  const { slides, contents, added } = accepted(html);
  const theme = { ...NO_THEME, ...added };
  return [writeTheme(theme), ...slides.map((slide) => writeSlide(slide, { theme, contents }))].join("\n");
};

for (const [name, html] of STORED) {
  test(`[DECK-3] the deck ${name} looks the same from what is stored of it`, async ({ page }, info) => {
    const originals = await originalsOf(page, { html, info });
    const others = await picturesOf(page, { html: pageOf(FRAME + BASE, storedAs(html)), name: "stored", info });
    await expectSame(page, { originals, others });
  });
}
