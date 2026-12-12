import type { Locator } from "@playwright/test";
import { refused } from "../tests/support/deck-html.ts";
import { decks } from "../tests/support/trial-decks.ts";
import { openDeck, publishDeck } from "./support/deck.ts";
import { expectSame, pageOf, picturesOf, sheetOf } from "./support/look.ts";
import { test } from "./support/test.ts";

test.use({ viewport: { width: 1920, height: 1400 } });
test.setTimeout(60_000);

/** A picture of a slide without its lines, which plain HTML does not show. */
const shotOf = async (slide: Locator): Promise<string> => {
  await slide.locator("img:not([src])").waitFor({ state: "detached" });
  await slide.locator("line").evaluateAll((lines) => { for (const line of lines) line.remove(); });
  return (await slide.screenshot()).toString("base64");
};

for (const [name, html] of decks.filter(([, deck]) => refused(deck).length === 0)) {
  test(`[DECK-3] the deck ${name} looks in a show as it was written`, async ({ page, command }, info) => {
    const originals = await picturesOf(page, { html: pageOf(sheetOf(html), html), name: "written", info });
    const view = await openDeck(page, await publishDeck(command, { html }));
    await view.getByRole("button", { name: "Present" }).click();
    const others: string[] = [];
    for (const [at] of originals.entries()) {
      await view.getByRole("group", { name: `Slide ${String(at + 1)} of` }).waitFor();
      others.push(await shotOf(view.locator(".box .slide")));
      await page.keyboard.press("ArrowRight");
    }
    await expectSame(page, { originals, others });
  });
}
