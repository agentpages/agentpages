import { expect, type FrameLocator, type Locator, type Page } from "@playwright/test";
import { inTurn } from "../../tests/support/store.ts";
import type { Deployment } from "../../tests/support/agent.ts";
import { openDeck, publishDeck, type PublishedDeck } from "./deck.ts";

interface Point {
  x: number;
  y: number;
}

/** A deck that a person has open to change it. */
export interface OpenEditor {
  deck: PublishedDeck;
  page: Page;
  view: FrameLocator;
}

export const editDeck = async (page: Page, { command, html }: { command: Deployment; html: string }): Promise<OpenEditor> => {
  const deck = await publishDeck(command, { html });
  return openEditor(page, deck);
};

/** Opens a deck to change it, with a click beside the slide: a browser does not always give a frame the focus that it takes when it opens. */
export const openEditor = async (page: Page, deck: PublishedDeck): Promise<OpenEditor> => {
  const view = await openDeck(page, deck);
  await view.getByRole("application").waitFor();
  await view.locator(".stage").click({ position: { x: 4, y: 4 } });
  await expect(view.getByRole("application")).toBeFocused();
  return { deck, page, view };
};

/** What stands on the slide itself and has some words. */
export const onStage = ({ view }: OpenEditor, words: string): Locator => view.locator(".box section > [data-element]").filter({ hasText: words }).first();

/** The words of what stands on the slide itself or in something on it, in the order in which they are painted. */
export const orderIn = (parent: Locator): Promise<string[]> => parent.evaluate((element) => [...element.children].map((child) => child.textContent.trim()));

export const sectionOf = ({ view }: OpenEditor): Locator => view.locator(".box section");

const boxOf = async (locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> => {
  const box = await locator.boundingBox();
  if (box === null) throw new Error("It is not shown.");
  return box;
};

/** Where a point of the slide is in the window, from its px on the slide. */
export const pointAt = async ({ view }: OpenEditor, { x, y }: Point): Promise<Point> => {
  const { x: left, y: top, width } = await boxOf(view.locator(".box section"));
  return { x: left + (x * width) / 1920, y: top + (y * width) / 1920 };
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
const drawn = (page: Page): Promise<unknown> => page.evaluate(() => new Promise((resolve) => { requestAnimationFrame(() => { requestAnimationFrame(resolve); }); }));

/** Drags from one point by way of others and lets go. */
export const drag = async (page: Page, points: readonly Point[]): Promise<void> => {
  await pull(page, points);
  await drawn(page);
  await page.mouse.up();
};

/** Drags something by so many px of the slide. */
export const dragBy = async (editor: OpenEditor, { what, by }: { what: Locator; by: Point }): Promise<void> => {
  const from = await middleOf(what);
  const { width } = await boxOf(editor.view.locator(".box section"));
  await drag(editor.page, [from, { x: from.x + (by.x * width) / 1920, y: from.y + (by.y * width) / 1920 }]);
};

export interface Placed {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** What an element says of its own place, in whole px of the slide. */
export const placeOf = (what: Locator): Promise<Placed> =>
  what.evaluate((element) => {
    const look = getComputedStyle(element);
    const px = (name: string): number => Math.round(Number(look.getPropertyValue(name).replace("px", "")));
    return { left: px("left"), top: px("top"), width: px("width"), height: px("height") };
  });

/** The words of what is selected, as they are said to who does not see the slide. */
export const saidIn = ({ view }: OpenEditor): Locator => view.locator(".said");

export const handleOf = ({ view }: OpenEditor, name: string): Locator => view.locator(`[data-handle="${name}"]`);

/** The outlines of what is selected. */
export const outlinesIn = ({ view }: OpenEditor): Locator => view.locator(".outline:visible");
