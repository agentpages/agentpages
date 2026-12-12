import { expect, type FrameLocator, type Locator, type Page } from "@playwright/test";
import { DRAWN } from "../tests/support/drawn-deck.ts";
import { deckEdit, wordsOf } from "../tests/support/slides.ts";
import { inTurn } from "../tests/support/store.ts";
import { openDeck, publishDeck, type PublishedDeck } from "./support/deck.ts";
import { expectSame } from "./support/look.ts";
import { test } from "./support/test.ts";

const FOUR = `<section><h1>One</h1></section><section><h1>Two</h1><p>more</p></section><section><h1>Three</h1></section><section><h1>Four</h1></section>`;

const OUTLINE = ["s1", "s2", "s3", "s4"].map((id) => ({ id, kind: "slide", set: { skipped: id === "s3" ? true : null } }));

/** How long an agent's change may take to show, once the Store took it. */
const SOON_MS = 300;

const stageOf = (view: FrameLocator): Locator => view.locator(".box");

const titleOf = (view: FrameLocator): Locator => stageOf(view).locator("h1");

const screenOf = (view: FrameLocator): Locator => view.locator(".screen");

/** Writes a heading anew, as an agent does. Resolves with how long it took to show on each page. */
const reword = async (deck: PublishedDeck, { views, text }: { views: readonly [FrameLocator, FrameLocator]; text: string }): Promise<number[]> => {
  const id = (await titleOf(views[0]).getAttribute("data-element")) ?? "";
  await deck.commit([wordsOf("s1", { contents: new Map([[id, { words: [{ text }] }]]) })]);
  const taken = Date.now();
  return Promise.all(
    views.map(async (view) => {
      await titleOf(view).filter({ hasText: text }).waitFor();
      return Date.now() - taken;
    }),
  );
};

const another = async (page: Page, deck: PublishedDeck): Promise<FrameLocator> => openDeck(await page.context().newPage(), deck);

test("[DECK-28] two windows agree: each shows what an agent changes within 300 ms, and keeps the slide it is at", async ({ page, command }) => {
  const deck = await publishDeck(command, { html: FOUR });
  const views = [await openDeck(page, deck), await another(page, deck)] as const;
  const times = [await reword(deck, { views, text: "First" }), await reword(deck, { views, text: "Second" }), await reword(deck, { views, text: "Third" })].flat();
  await page.keyboard.press("ArrowRight");
  await deck.commit([deckEdit({ ops: [{ op: "set", root: "kinds", set: { "h1/color": "#ff0000" } }] })]);

  expect(Math.max(...times)).toBeLessThan(SOON_MS);
  await expect(titleOf(views[0])).toHaveText("Two");
  await expect(titleOf(views[1])).toHaveText("Third");
  await Promise.all(views.map((view) => expect(titleOf(view)).toHaveCSS("color", "rgb(255, 0, 0)")));
});

test("[SLIDE-28] [DECK-30] arrows move a show past the skipped slide to its end, and going on from there leaves it", async ({ page, command }) => {
  const view = await openDeck(page, await publishDeck(command, { html: FOUR, outline: OUTLINE }));
  await page.keyboard.press("f");
  await expect(screenOf(view)).toHaveAttribute("data-mode", "show");
  const seen = await inTurn(["ArrowRight", "ArrowRight", "ArrowLeft", "Space"], async (key) => {
    await page.keyboard.press(key);
    return titleOf(view).innerText();
  });
  await page.keyboard.press("ArrowRight");
  await expect(view.getByText("End of the show. Go on to leave it.")).toBeVisible();
  await page.keyboard.press("ArrowRight");

  expect(seen).toStrictEqual(["Two", "Four", "Two", "Four"]);
  await expect(screenOf(view)).toHaveAttribute("data-mode", "browse");
  await expect(titleOf(view)).toHaveText("Four");
});

test("[SLIDE-28] [PAGES-23] a show has all of the screen, a click goes on, and leaving full screen leaves the show", async ({ page, command }) => {
  const view = await openDeck(page, await publishDeck(command, { html: FOUR }));
  await view.getByRole("button", { name: "Present" }).click();
  await page.waitForFunction(() => document.fullscreenElement !== null);
  await stageOf(view).click();
  await expect(titleOf(view)).toHaveText("Two");
  await page.evaluate(() => document.exitFullscreen());

  await expect(screenOf(view)).toHaveAttribute("data-mode", "browse");
});

test("[DECK-25] an agent gets the picture of a deck that a person sees", async ({ page, command }) => {
  const deck = await publishDeck(command, { html: DRAWN });
  const rendered = (await deck.render()).toString("base64");
  await page.setViewportSize({ width: 1280, height: 844 });
  await (await openDeck(page, deck)).locator(".strip img[src]").waitFor();
  const seen = (await page.locator("iframe").screenshot()).toString("base64");

  await expectSame(page, { originals: [seen], others: [rendered] });
});

test("[DECK-26] nothing of a slide asks another address for anything", async ({ page, command }) => {
  const asked: string[] = [];
  page.on("request", (request) => { asked.push(new URL(request.url()).origin); });
  const deck = await publishDeck(command, { html: DRAWN });
  await openDeck(page, deck);
  const view = page.frameLocator("iframe");
  await inTurn(["Slide 2", "Slide 3", "Slide 4"], (name) => view.getByRole("button", { name }).click());
  await expect(view.locator(".box li").first()).toBeVisible();

  expect(new Set(asked.filter((origin) => !/^null$|localhost/u.test(origin)))).toStrictEqual(new Set());
});
