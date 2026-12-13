import { expect, type FrameLocator, type Locator } from "@playwright/test";
import { PLAN } from "../tests/support/drawn-boards.ts";
import { editBoard, openBoard } from "./support/board.ts";
import { drag, middleOf } from "./support/edit.ts";
import { test } from "./support/test.ts";

const noteIn = (view: FrameLocator, words: string): Locator => view.locator("[data-id].sticky", { hasText: words });

const isNear = (one: { x: number; y: number }, other: { x: number; y: number }): boolean => Math.hypot(one.x - other.x, one.y - other.y) < 8;

test.use({ viewport: { width: 1440, height: 900 } });

test("[BOARD-20] a person makes a note, types in it and moves it, others see it, and each is taken back as one step", async ({ page, context, command }) => {
  const { board, view } = await editBoard(page, { command, elements: PLAN });
  const others = await openBoard(await context.newPage(), board);
  await page.bringToFront();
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
