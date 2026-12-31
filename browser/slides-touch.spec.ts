import { type CDPSession, expect, type Page } from "@playwright/test";
import { middleOf, pull } from "./support/edit.ts";
import { editDeck, handleOf, onStage, outlinesIn, placeOf, pointAt } from "./support/deck.ts";
import { inTurn } from "../tests/support/turns.ts";
import { test } from "./support/test.ts";

const BOX = "position:absolute;width:500px;height:300px;background:#ede9fe;font-size:40px";

const ONE = `<section><shape kind="rect" style="${BOX};left:200px;top:200px">A</shape></section><section><h1>Two</h1></section><section><h1>Three</h1></section>`;

const FINGER = { hasTouch: true, viewport: { width: 1024, height: 768 } };

interface Point {
  x: number;
  y: number;
}

/** A finger on the screen of a page. */
const fingerOn = async (page: Page): Promise<(type: "touchStart" | "touchMove" | "touchEnd", at?: Point) => Promise<void>> => {
  const session: CDPSession = await page.context().newCDPSession(page);
  return async (type, at) => {
    await session.send("Input.dispatchTouchEvent", { type, touchPoints: at === undefined ? [] : [at] });
  };
};

const between = (from: Point, to: Point): Point[] => [1, 2, 3, 4, 5, 6].map((step) => ({ x: from.x + ((to.x - from.x) * step) / 6, y: from.y + ((to.y - from.y) * step) / 6 }));

test.describe("with a finger", () => {
  test.use(FINGER);

  test("[DECK-64] a finger drags an element, and its handles are large enough to press", async ({ page, command }) => {
    const editor = await editDeck(page, { command, html: ONE });
    const finger = await fingerOn(page);
    const [from, to] = [await middleOf(onStage(editor, "A")), await pointAt(editor, { x: 900, y: 700 })];
    await finger("touchStart", from);
    await inTurn(between(from, to), (at) => finger("touchMove", at));
    await finger("touchEnd");

    await expect(outlinesIn(editor)).toHaveCount(1);
    expect((await placeOf(onStage(editor, "A"))).left).toBeGreaterThan(600);
    expect((await handleOf(editor, "se").boundingBox())?.width).toBeGreaterThanOrEqual(24);
  });

  test("[DECK-71] a finger that rests on a slide of the strip takes it along, and one that does not scrolls", async ({ page, command }) => {
    const editor = await editDeck(page, { command, html: ONE });
    const finger = await fingerOn(page);
    const slides = editor.view.locator("[data-slide]");
    const [first, third] = [await middleOf(slides.first()), await middleOf(slides.nth(2))];
    await finger("touchStart", first);
    await inTurn(between(first, third), (at) => finger("touchMove", at));
    await finger("touchEnd");
    const before = await slides.first().getAttribute("data-slide");
    await finger("touchStart", first);
    await expect(slides.first()).toHaveClass(/held/u);
    await inTurn(between(first, { x: third.x, y: third.y + 20 }), (at) => finger("touchMove", at));
    await finger("touchEnd");

    await expect(slides.nth(2)).toHaveAttribute("data-slide", before ?? "");
  });
});

/** How long each picture took that the browser drew while something went on, in ms. */
const framesWhile = async (page: Page, act: () => Promise<void>): Promise<number[]> => {
  const frame = page.frames().at(-1);
  if (frame === undefined) throw new Error("There is no view.");
  const measured = frame.evaluate(() => new Promise<number[]>((resolve) => {
    const times: number[] = [];
    const next = (now: number): void => {
      times.push(now);
      if (times.length < 60) requestAnimationFrame(next);
      else resolve(times.slice(1).map((time, at) => time - (times[at] ?? time)));
    };
    requestAnimationFrame(next);
  }));
  await act();
  return measured;
};

const MANY = `<section>${Array.from({ length: 120 }, (_, at) => `<shape kind="rect" style="position:absolute;left:${String(60 + (at % 12) * 150)}px;top:${String(60 + Math.floor(at / 12) * 100)}px;width:120px;height:70px;background:#dbeafe">${String(at)}</shape>`).join("")}</section>`;

test("[DECK-64] a drag over a slide with 120 elements keeps up with the screen", async ({ page, command }) => {
  const editor = await editDeck(page, { command, html: MANY });
  const from = await middleOf(onStage(editor, "0"));
  await pull(page, [from, { x: from.x + 10, y: from.y + 10 }]);
  const frames = await framesWhile(page, async () => {
    await inTurn(Array.from({ length: 12 }, (_, at) => at), (at) => page.mouse.move(from.x + 20 * at, from.y + 10 * at, { steps: 4 }));
  });
  await page.mouse.up();
  const middle = frames.toSorted((one, other) => one - other)[Math.floor(frames.length / 2)];

  expect(middle).toBeLessThan(20);
});
