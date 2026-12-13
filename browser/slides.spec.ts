import { expect, type FrameLocator, type Locator, type Page } from "@playwright/test";
import { DRAWN } from "../tests/support/drawn-deck.ts";
import { copySaying, deckEdit, rewordedOf } from "../tests/support/slides.ts";
import { inTurn } from "../tests/support/store.ts";
import { openDeck, publishDeck } from "./support/deck.ts";
import { expectSame } from "./support/look.ts";
import { test } from "./support/test.ts";
import type { TypedPage } from "./support/typed-page.ts";

const FOUR = `<section><h1>One</h1></section><section><h1>Two</h1><p>more</p></section><section><h1>Three</h1></section><section><h1>Four</h1></section>`;

const OUTLINE = ["s1", "s2", "s3", "s4"].map((id) => ({ id, kind: "slide", set: { skipped: id === "s3" ? true : null } }));

const stageOf = (view: FrameLocator): Locator => view.locator(".box");

const titleOf = (view: FrameLocator): Locator => stageOf(view).locator("h1");

const screenOf = (view: FrameLocator): Locator => view.locator(".screen");

/** Writes a heading anew, as an agent does. Resolves once each page shows it. */
const reword = async (deck: TypedPage, { views, was, text }: { views: readonly [FrameLocator, FrameLocator]; was: string; text: string }): Promise<void> => {
  const id = (await titleOf(views[0]).getAttribute("data-element")) ?? "";
  await deck.commit([rewordedOf(id, { yjs: copySaying(was), now: { words: [{ text }] } })]);
  await Promise.all(views.map((view) => titleOf(view).filter({ hasText: text }).waitFor()));
};

const another = async (page: Page, deck: TypedPage): Promise<FrameLocator> => openDeck(await page.context().newPage(), deck);

test("[DECK-28] two windows agree: each shows what an agent changes, and keeps the slide it is at", async ({ page, command }) => {
  const deck = await publishDeck(command, { html: FOUR });
  const views = [await openDeck(page, deck), await another(page, deck)] as const;
  await reword(deck, { views, was: "One", text: "Third" });
  await page.keyboard.press("ArrowRight");
  await deck.commit([deckEdit({ ops: [{ op: "set", root: "kinds", set: { "h1/color": "#ff0000" } }] })]);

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

test("[DECK-25] [DECK-61] an agent gets the picture of a deck that a person who reads it sees, with nothing to change it by", async ({ browser, command }) => {
  const deck = await publishDeck(command, { html: DRAWN });
  const rendered = (await deck.render()).toString("base64");
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 844 } })).newPage();
  const view = await openDeck(page, { url: await deck.share() });
  await view.locator(".strip img[src]").waitFor();
  await expect(view.locator(".overlay, .tools, [role=application]")).toHaveCount(0);
  const seen = (await page.locator("iframe").screenshot()).toString("base64");

  await expectSame(page, { originals: [seen], others: [rendered] });
});

test("[DECK-25] the items of a list have the space between them that the list says", async ({ page, command }) => {
  const deck = await publishDeck(command, { html: `<section><ul style="row-gap: 24px; font-size: 20px; line-height: 1.5"><li>One</li><li>Two</li><li>Three</li></ul></section>` });
  const items = (await openDeck(page, deck)).locator(".box li");
  const tops = await items.evaluateAll((all: HTMLElement[]) => all.map(({ offsetTop }) => offsetTop));

  expect(tops).toEqual([0, 54, 108]);
});

test("[DECK-25] a picture that is on its way has a quiet place of its size, without its words", async ({ page, command }) => {
  const deck = await publishDeck(command, { html: '<section><img src="file:dusk" alt="Dusk" style="width:480px;height:320px"></section>' });
  const picture = (await openDeck(page, deck)).locator(".box img");
  await expect(picture).toHaveAttribute("data-picture", "shown");
  await picture.evaluate((node) => { node.dataset.picture = "late"; });

  await expect(picture).toHaveCSS("color", "rgba(0, 0, 0, 0)");
  await expect(picture).toHaveCSS("background-color", "rgba(128, 128, 128, 0.12)");
  await expect(picture).toHaveCSS("width", "480px");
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
