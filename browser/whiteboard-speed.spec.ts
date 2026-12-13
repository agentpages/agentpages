import { expect } from "@playwright/test";
import { crowd, setting } from "../tests/support/drawn-boards.ts";
import { elementIn, openBoard, publishBoard } from "./support/board.ts";
import { drawingsIn, expectWithin, frameTime, turnTime, watchDrawing } from "./support/speed.ts";
import { test } from "./support/test.ts";

test.describe.configure({ mode: "serial" });

/** The budgets are for 2,000 elements, and 5,000 may take twice as long. */
const CROWDS = [[2000, 1], [5000, 2]] as const;

for (const [count, times] of CROWDS) {
  test(`[WHITEBOARD-2] a board of ${String(count)} elements moves and zooms with each frame`, async ({ page, command }, info) => {
    const view = await openBoard(page, await publishBoard(command, crowd(count)));
    const canvas = view.locator(".canvas");
    await expectWithin(info, { name: "Pan of all of it", ms: 20 * times, measure: () => frameTime(canvas, { deltaX: 6, deltaY: 4 }) });
    await expectWithin(info, { name: "Zoom from all of it", ms: 20 * times, measure: () => frameTime(canvas, { deltaY: -6, ctrlKey: true }) });
    await page.keyboard.press("Control+0");
    await expectWithin(info, { name: "Pan at 100%", ms: 20 * times, measure: () => frameTime(canvas, { deltaX: 40, deltaY: 30 }) });
    await expectWithin(info, { name: "Zoom at 100%", ms: 20 * times, measure: () => frameTime(canvas, { deltaY: 4, ctrlKey: true }) });
    await expectWithin(info, { name: "Culling", ms: 1 * times, measure: () => turnTime(canvas, { deltaX: 2 }) });
  });

  test(`[WHITEBOARD-1] a board of ${String(count)} elements is there soon, and a change of one element too`, async ({ page, command }, info) => {
    await watchDrawing(page);
    const board = await publishBoard(command, crowd(count));
    const canvas = (await openBoard(page, board)).locator(".canvas");
    let x = 0;
    const change = async (): Promise<number> => {
      x += 1;
      const before = (await drawingsIn(canvas)).length;
      await board.edit(setting("e0", { text: `Again ${String(x)}` }));
      await expect(elementIn(page.frameLocator("iframe"), "e0")).toHaveText(`Again ${String(x)}`);
      const last = (await drawingsIn(canvas))[before];
      return (last?.changed ?? Infinity) - (last?.came ?? 0);
    };
    await expectWithin(info, { name: "Change of one element", ms: 4 * times, measure: change });
    const open = async (): Promise<number> => {
      await openBoard(page, board);
      await page.waitForTimeout(500);
      const [first] = await drawingsIn(canvas);
      return (first?.painted ?? Infinity) - (first?.came ?? 0);
    };
    await expectWithin(info, { name: "Open to first paint", ms: 300 * times, measure: open });
  });
}
