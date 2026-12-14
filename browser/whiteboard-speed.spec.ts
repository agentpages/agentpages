import { expect } from "@playwright/test";
import { crowd, setting } from "../tests/support/drawn-boards.ts";
import { editBoard, elementIn, openBoard, publishBoard } from "./support/board.ts";
import { drag, middleOf } from "./support/edit.ts";
import { dragged, drawingsIn, expectWithin, gridPaints, turnTime, turnWork, watchDrawing } from "./support/speed.ts";
import { test } from "./support/test.ts";

test.describe.configure({ mode: "serial" });

/** The budgets are for 2,000 elements, and 5,000 may take twice as long. */
const CROWDS = [[2000, 1], [5000, 2]] as const;

/** How far from the pointer the elements near it pull what is dragged, in px, along both axes. */
const MOST_PULLED = 9;

for (const [count, times] of CROWDS) {
  test(`[WHITEBOARD-2] a board of ${String(count)} elements moves and zooms with each frame`, async ({ page, command }, info) => {
    test.slow();
    const view = await openBoard(page, await publishBoard(command, crowd(count)));
    const canvas = view.locator(".canvas");
    await expectWithin(info, { name: "Pan of all of it", ms: 5 * times, measure: () => turnWork(canvas, { deltaX: 6, deltaY: 4 }) });
    await expectWithin(info, { name: "Zoom from all of it", ms: 5 * times, measure: () => turnWork(canvas, { deltaY: -6, ctrlKey: true }) });
    await view.locator(".actual").click();
    await expect(view.locator(".actual")).toHaveText("100%");
    await expect(view.locator(".world")).not.toHaveAttribute("data-moving");
    await expectWithin(info, { name: "Pan at 100%", ms: 5 * times, measure: () => turnWork(canvas, { deltaX: 40, deltaY: 30 }) });
    await expectWithin(info, { name: "Zoom at 100%", ms: 5 * times, measure: () => turnWork(canvas, { deltaY: 4, ctrlKey: true }) });
    expect(await gridPaints(canvas, { deltaY: 4, ctrlKey: true })).toBe(0);
    await expectWithin(info, { name: "Culling", ms: 1 * times, measure: () => turnTime(canvas, { deltaX: 1300 }) });
  });

  test(`[WHITEBOARD-7] a hundred among ${String(count)} elements are dragged with each frame`, async ({ page, command }, info) => {
    test.slow();
    const { view } = await editBoard(page, { command, elements: crowd(count) });
    const across = Math.ceil(Math.sqrt(count * 1.4));
    const [first, last] = [await middleOf(elementIn(view, "e0")), await middleOf(elementIn(view, `e${String(11 * across + 10)}`))];
    await drag(page, [{ x: first.x - 24, y: first.y - 24 }, { x: first.x + 30, y: first.y + 30 }, last]);
    await expect(view.locator(".spoken")).toHaveText(/^1\d\d selected$/u);
    const held = elementIn(view, `e${String(5 * across + 7)}`);
    const dragBack = async (): Promise<Awaited<ReturnType<typeof dragged>>> => {
      const from = await middleOf(held);
      const took = await dragged(page, { canvas: view.locator(".canvas"), from });
      const { x, y } = await middleOf(held);
      expect(Math.hypot(x - from.x - 178, y - from.y - 89)).toBeLessThan(MOST_PULLED);
      await page.keyboard.press("ControlOrMeta+z");
      return took;
    };
    await expectWithin(info, { name: "Drag of a hundred", ms: 20 * times, measure: async () => (await dragBack()).work });
    await expectWithin(info, { name: "Letting go of a hundred", ms: 100 * times, measure: async () => (await dragBack()).drop });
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
    await expectWithin(info, { name: "Change of one element", ms: 16 * times, measure: change });
    const open = async (): Promise<number> => {
      await openBoard(page, board);
      await page.waitForTimeout(500);
      const [first] = await drawingsIn(canvas);
      return (first?.painted ?? Infinity) - (first?.came ?? 0);
    };
    await expectWithin(info, { name: "Open to first paint", ms: 300 * times, measure: open });
  });
}
