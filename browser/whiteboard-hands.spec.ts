import { type BrowserContext, expect, type FrameLocator, type Locator, type Page } from "@playwright/test";
import type { Deployment } from "../tests/support/agent.ts";
import { PLAN } from "../tests/support/drawn-boards.ts";
import { editBoard, elementIn, openBoard, publishBoard } from "./support/board.ts";
import { drag, middleOf } from "./support/edit.ts";
import { test } from "./support/test.ts";
import { publishTyped, type TypedPage } from "./support/typed-page.ts";

const noteIn = (view: FrameLocator, words: string): Locator => view.locator("[data-id].sticky", { hasText: words });

/** A board that one person changes, and that another one has open too. */
const openTwice = async (page: Page, { command, context }: { command: Deployment; context: BrowserContext }): Promise<[FrameLocator, FrameLocator]> => {
  const { board, view } = await editBoard(page, { command, elements: PLAN });
  const others = await openBoard(await context.newPage(), board);
  await page.bringToFront();
  return [view, others];
};

const isNear = (one: { x: number; y: number }, other: { x: number; y: number }): boolean => Math.hypot(one.x - other.x, one.y - other.y) < 8;

test.use({ viewport: { width: 1440, height: 900 } });

test("[BOARD-20] a person makes a note, types in it and moves it, others see it, and each is taken back as one step", async ({ page, context, command }) => {
  const [view, others] = await openTwice(page, { command, context });
  await view.getByRole("button", { name: "Note" }).click();
  await page.mouse.click(700, 640);
  await page.keyboard.type("Made by hand");
  await page.keyboard.press("Escape");
  const [note, theirs] = [noteIn(view, "Made by hand"), noteIn(others, "Made by hand")];
  const made = await middleOf(note);
  await drag(page, [made, { x: made.x + 60, y: made.y - 40 }, { x: 1060, y: 250 }]);
  const moved = await middleOf(note);
  await expect.poll(async () => isNear(await middleOf(theirs), moved)).toBe(true);
  await page.keyboard.press("ControlOrMeta+z");
  const back = await middleOf(note);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(note).toHaveCount(0);
  await expect(view.locator("[data-id].sticky")).toHaveCount(5);
  await page.keyboard.press("ControlOrMeta+z");

  expect([isNear(made, { x: 700, y: 640 }), isNear(moved, { x: 1060, y: 250 }), isNear(back, made)]).toStrictEqual([true, true, true]);
  await expect(view.locator("[data-id].sticky")).toHaveCount(4);
  await expect(others.locator("[data-id].sticky")).toHaveCount(4);
});

const strokeBox = (line: Locator): Promise<{ left: number; top: number; right: number; bottom: number }> =>
  line.locator(".stroke").evaluate((stroke) => {
    const { left, top, right, bottom } = stroke.getBoundingClientRect();
    return { left, top, right, bottom };
  });

test("[WHITEBOARD-4] [BOARD-19] an arrow that is drawn between two elements has words and follows them, for others too", async ({ page, context, command }) => {
  const [view, others] = await openTwice(page, { command, context });
  const [note, box] = [noteIn(view, "Love the dark mode"), view.locator("[data-id=fix]")];
  const [from, to] = [await middleOf(note), await middleOf(box)];
  await view.getByRole("button", { name: "Arrow" }).click();
  await drag(page, [from, { x: 600, y: 600 }, to]);
  const words = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const arrow = view.locator("[data-id].line").last();
  await page.mouse.dblclick(words.x, words.y);
  await page.keyboard.type("ask them first");
  await page.keyboard.press("Escape");
  const drawn = await strokeBox(arrow);
  await drag(page, [to, { x: to.x + 40, y: to.y - 20 }, { x: to.x + 120, y: to.y - 60 }]);
  const followed = await strokeBox(arrow);

  await expect(others.locator("[data-id].line", { hasText: "ask them first" })).toHaveCount(1);
  await expect.poll(async () => (await strokeBox(others.locator("[data-id].line", { hasText: "ask them first" }))).right).toBeCloseTo(followed.right, 0);
  expect(drawn.right).toBeLessThan(to.x);
  expect(Math.abs(followed.right - drawn.right - 120)).toBeLessThan(12);
});

/** Copies an element of the plan by the keys, and pastes it on another board. Gives the view of that. */
const pasteOn = async (page: Page, { command, copied, board }: { command: Deployment; copied: string; board: TypedPage }): Promise<FrameLocator> => {
  const { view } = await editBoard(page, { command, elements: PLAN });
  const other = await page.context().newPage();
  const there = await openBoard(other, board);
  await page.bringToFront();
  await elementIn(view, copied).click();
  await page.keyboard.press("ControlOrMeta+c");
  await other.bringToFront();
  await there.getByRole("button", { name: "Select" }).click();
  await other.keyboard.press("ControlOrMeta+v");
  return there;
};

test("[WHITEBOARD-9] what is copied from one board by the keys is pasted on another", async ({ page, command }) => {
  const board = await publishBoard(command, [{ id: "n", kind: "sticky", set: { at: [2000, 0], text: "Here already" } }]);
  const there = await pasteOn(page, { command, copied: "n4", board });

  await expect(there.locator("[data-id].sticky")).toHaveCount(5);
  await expect(noteIn(there, "Love the dark mode")).toBeVisible();
});

test("[WHITEBOARD-7] a text that is made narrower is as high as its words are in the browser", async ({ page, command }) => {
  const text = { id: "t", kind: "text", set: { at: [0, 0], size: [400, 40], text: "What we know of the people who wait for this, and why it matters to them" } };
  const { view } = await editBoard(page, { command, elements: [text] });
  const node = elementIn(view, "t");
  await node.click();
  const corner = await middleOf(view.locator('[data-handle="se"]'));
  await drag(page, [corner, { x: corner.x - 60, y: corner.y + 40 }, { x: corner.x - 220, y: corner.y + 300 }]);
  const [height, words, width] = await node.evaluate((element: HTMLElement) => [element.offsetHeight, element.querySelector<HTMLElement>(".words")?.offsetHeight ?? 0, element.offsetWidth]);

  expect(width).toBeLessThan(200);
  expect(height).toBeGreaterThan(100);
  expect(height).toBe(words);
});

test("[BOARD-37] a picture that is pasted on another page is seen there", async ({ page, command }) => {
  const there = await pasteOn(page, { command, copied: "dusk", board: await publishTyped(command, { typeId: "whiteboard", title: "Another" }) });

  await expect(there.locator('[data-picture="shown"]')).toBeVisible();
});
