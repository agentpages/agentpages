import type { FrameLocator, Page } from "@playwright/test";
import { inTurn } from "../tests/support/store.ts";
import { openDeck, publishDeck } from "./support/deck.ts";
import { expectSame } from "./support/look.ts";
import { originalsOf, STORED } from "./support/deck-pictures.ts";
import { test } from "./support/test.ts";

test.use({ viewport: { width: 1920, height: 1400 } });
test.setTimeout(60_000);

/** A picture of the slide of a show without its lines, which plain HTML does not show. Then the show goes on. */
const shotOf = async (page: Page, { view, number }: { view: FrameLocator; number: number }): Promise<string> => {
  await view.getByRole("group", { name: `Slide ${String(number)} of` }).waitFor();
  const slide = view.locator(".box .slide");
  await slide.locator("img:not([src])").waitFor({ state: "detached" });
  await slide.locator("line").evaluateAll((lines) => { for (const line of lines) line.remove(); });
  const shot = await slide.screenshot();
  await page.keyboard.press("ArrowRight");
  return shot.toString("base64");
};

for (const [name, html] of STORED) {
  test(`[DECK-25] the deck ${name} looks in a show as it was written`, async ({ page, command }, info) => {
    const originals = await originalsOf(page, { html, info });
    const view = await openDeck(page, await publishDeck(command, { html }));
    await view.getByRole("button", { name: "Present" }).click();
    const others = await inTurn([...originals.keys()], (at) => shotOf(page, { view, number: at + 1 }));
    await expectSame(page, { originals, others });
  });
}
