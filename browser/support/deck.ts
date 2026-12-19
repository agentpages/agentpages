import type { FrameLocator, Locator, Page } from "@playwright/test";
import type { Deployment } from "../../tests/support/agent.ts";
import { deckOps, type DeckSaid } from "../../tests/support/slides.ts";
import { boxOf, drag, middleOf, type Point } from "./edit.ts";
import { type Photo, PHOTO, publishTyped, type TypedPage } from "./typed-page.ts";

interface DeckToPublish extends DeckSaid {
  html: string;
  title?: string;
  /** What the two photos are that the decks of the tests name. */
  photos?: Record<"dusk" | "arches", Photo>;
}

/** Publishes a deck from HTML, with the photos that the decks of the tests name. */
export const publishDeck = async (deployment: Deployment, { html, title = "Deck", photos = { dusk: PHOTO, arches: PHOTO }, ...said }: DeckToPublish): Promise<TypedPage> => {
  const deck = await publishTyped(deployment, { typeId: "slides", title });
  await Promise.all(Object.entries(photos).map(([id, photo]) => deck.putFile(id, photo)));
  await deck.commit(deckOps(html, said));
  return deck;
};

/** Opens a deck. */
export const openDeck = async (page: Page, { url }: Pick<TypedPage, "url">): Promise<FrameLocator> => {
  await page.goto(url);
  const view = page.frameLocator("iframe");
  await view.locator(".box section").waitFor();
  return view;
};

/** A deck that a person has open to change it. */
export interface OpenEditor {
  deck: TypedPage;
  page: Page;
  view: FrameLocator;
}

export const editDeck = async (page: Page, { command, html }: { command: Deployment; html: string }): Promise<OpenEditor> => {
  const deck = await publishDeck(command, { html });
  return openEditor(page, deck);
};

export const openEditor = async (page: Page, deck: TypedPage): Promise<OpenEditor> => {
  const view = await openDeck(page, deck);
  await view.getByRole("application").waitFor();
  return { deck, page, view };
};

/** What stands on the slide itself and has some words. */
export const onStage = ({ view }: OpenEditor, words: string): Locator => view.locator(".box section > [data-element]").filter({ hasText: words }).first();

/** The words of what stands on the slide itself or in something on it, in the order in which they are painted. */
export const orderIn = (parent: Locator): Promise<string[]> => parent.evaluate((element) => [...element.children].map((child) => child.textContent.trim()));

export const sectionOf = ({ view }: OpenEditor): Locator => view.locator(".box section");

/** Where a point of the slide is in the window, from its px on the slide. */
export const pointAt = async ({ view }: OpenEditor, { x, y }: Point): Promise<Point> => {
  const { x: left, y: top, width } = await boxOf(view.locator(".box section"));
  return { x: left + (x * width) / 1920, y: top + (y * width) / 1920 };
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

/** What an element says of its own place, in whole px of the slide. One that was drawn anew meanwhile is asked again. */
export const placeOf = async (what: Locator): Promise<Placed> => {
  const place = await what.evaluate((element) => {
    if (!element.isConnected) return null;
    const look = getComputedStyle(element);
    const px = (name: string): number => Math.round(Number(look.getPropertyValue(name).replace("px", "")));
    return { left: px("left"), top: px("top"), width: px("width"), height: px("height") };
  });
  return place ?? placeOf(what);
};

/** The words of what is selected, as they are said to who does not see the slide. */
export const saidIn = ({ view }: OpenEditor): Locator => view.locator(".said");

export const handleOf = ({ view }: OpenEditor, name: string): Locator => view.locator(`[data-handle="${name}"]`);

/** The outlines of what is selected. */
export const outlinesIn = ({ view }: OpenEditor): Locator => view.locator(".outline:visible");
