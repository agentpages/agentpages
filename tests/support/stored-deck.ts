import { createDeckDocument, createSlideDocument } from "@agentpages/deck";
import { DECK, fromBase64, type Op, SLIDE } from "@agentpages/protocol";
import { slidesType } from "@agentpages/slides";
import * as Y from "yjs";
import { deckEdit, deckOps, type DeckSaid } from "./slides.ts";
import { HTML, inTurn } from "./store.ts";
import { type StoredFile, type StoredPage, storePage } from "./stored-page.ts";

const MODELS = new Map([
  [DECK, createDeckDocument({ maxSlides: 100, maxStyles: 100 }).model],
  [SLIDE, createSlideDocument({ maxElements: 1000 }).model],
]);

/** A page of the type of slides in a real Store, as an agent has it. */
export interface StoredDeck extends StoredPage {
  /** Edits what the slides share, as someone who has all of it. */
  edit: (...ops: Parameters<typeof deckEdit>[0]["ops"]) => Promise<void>;
}

export interface DeckToStore extends DeckSaid {
  /** Without any, nobody wrote the deck yet. */
  html?: string;
  files?: StoredFile[];
}

/** A copy of what the slides share, from the ops that wrote it. */
const sharedIn = (ops: readonly Op[]): Y.Doc => {
  const yjs = new Y.Doc();
  for (const one of ops) if (one.op === "merge" && one.collection === DECK) Y.applyUpdate(yjs, fromBase64(one.update));
  return yjs;
};

/** Publishes a deck from HTML, with its files. */
export const storeDeck = async ({ html, files = [], ...said }: DeckToStore): Promise<StoredDeck> => {
  const page = await storePage({ type: slidesType(HTML), models: MODELS });
  await inTurn(files, page.putFile);
  const written = html === undefined ? [] : deckOps(html, said);
  if (written.length > 0) await page.commit(...written);
  const yjs = sharedIn(written);
  return { ...page, edit: (...ops) => page.commit(deckEdit({ yjs, ops })) };
};
