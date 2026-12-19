import { createDeckDocument, createDeckEditor, createSlideDocument, wordsModel } from "@agentpages/deck";
import { DECK, fromBase64, type Op, SLIDE, WORDS } from "@agentpages/protocol";
import type { Ports, Renderer, StoreConfig } from "@agentpages/server";
import { slidesType } from "@agentpages/slides";
import * as Y from "yjs";
import { deckEdit, deckOps, type DeckSaid } from "./slides.ts";
import { ADVERTISED, HTML, inTurn } from "./store.ts";
import { type StoredFile, type StoredPage, storePage } from "./stored-page.ts";

const DOCUMENTS = { deck: createDeckDocument({ maxSlides: 101, maxStyles: 100 }), slide: createSlideDocument({ maxElements: 1000 }) };

/** What a Store needs to have decks. */
export const DECK_PORTS: Required<Pick<Ports, "models" | "decks">> = {
  models: new Map([
    [DECK, DOCUMENTS.deck.model],
    [SLIDE, DOCUMENTS.slide.model],
    [WORDS, wordsModel],
  ]),
  decks: createDeckEditor(DOCUMENTS),
};

/** The capability of a Store that has decks. */
export const WITH_DECKS: StoreConfig["capability"] = {
  ...ADVERTISED,
  state: { maxDocumentBytes: 1024, maxOpsPerCommit: 10, liveChanges: true, maxUpdateBytes: 1000, maxLiveBytes: 1000, models: [...DECK_PORTS.models.keys()] },
};

/** A page of the type of slides in a real Store, as an agent has it. */
export interface StoredDeck extends StoredPage {
  /** Edits what the slides share, as someone who has all of it. */
  edit: (...ops: Parameters<typeof deckEdit>[0]["ops"]) => Promise<void>;
}

export interface DeckToStore extends DeckSaid {
  /** Without any, nobody wrote the deck yet. */
  html?: string;
  files?: StoredFile[];
  /** Without one the Store has no browser. */
  renderer?: Renderer;
}

/** A copy of what the slides share, from the ops that wrote it. */
const sharedIn = (ops: readonly Op[]): Y.Doc => {
  const yjs = new Y.Doc();
  for (const one of ops) if (one.op === "merge" && one.collection === DECK) Y.applyUpdate(yjs, fromBase64(one.update));
  return yjs;
};

/** Publishes a deck from HTML, with its files. */
export const storeDeck = async ({ html, files = [], renderer, ...said }: DeckToStore): Promise<StoredDeck> => {
  const page = await storePage({ type: slidesType(HTML), ports: { ...DECK_PORTS, ...(renderer !== undefined && { renderer }) } });
  await inTurn(files, page.putFile);
  const written = html === undefined ? [] : deckOps(html, said);
  if (written.length > 0) await page.commit(...written);
  const yjs = sharedIn(written);
  return { ...page, edit: (...ops) => page.commit(deckEdit({ yjs, ops })) };
};
