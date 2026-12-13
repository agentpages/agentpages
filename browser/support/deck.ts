import type { FrameLocator, Page } from "@playwright/test";
import type { Deployment } from "../../tests/support/agent.ts";
import { deckOps, type DeckSaid } from "../../tests/support/slides.ts";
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

/** Opens a deck, with a click beside the slide: a browser does not always give a frame the focus that it takes when it opens. */
export const openDeck = async (page: Page, { url }: Pick<TypedPage, "url">): Promise<FrameLocator> => {
  await page.goto(url);
  const view = page.frameLocator("iframe");
  await view.locator(".box section").waitFor();
  await view.locator(".stage").click({ position: { x: 4, y: 4 } });
  return view;
};
