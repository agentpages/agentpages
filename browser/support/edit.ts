import type { Locator, Page } from "@playwright/test";
import { inTurn } from "../../tests/support/turns.ts";

export interface Point {
  x: number;
  y: number;
}

export const boxOf = async (locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> => {
  const box = await locator.boundingBox();
  if (box === null) throw new Error("It is not shown.");
  return box;
};

/** The middle of something in the window. */
export const middleOf = async (locator: Locator): Promise<Point> => {
  const { x, y, width, height } = await boxOf(locator);
  return { x: x + width / 2, y: y + height / 2 };
};

/** Presses the mouse at one point and takes it to others in small steps, with the button still held. */
export const pull = async (page: Page, [from, ...to]: readonly Point[]): Promise<void> => {
  if (from === undefined) return;
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await inTurn(to, ({ x, y }) => page.mouse.move(x, y, { steps: 8 }));
};

/** Waits until the browser has drawn all that came before. */
export const drawn = (page: Page): Promise<unknown> =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(resolve);
        });
      }),
  );

/** Drags from one point by way of others and lets go. */
export const drag = async (page: Page, points: readonly Point[]): Promise<void> => {
  await pull(page, points);
  await drawn(page);
  await page.mouse.up();
};
