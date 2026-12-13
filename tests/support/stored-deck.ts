import { createDeckDocument, createDeckEditor, createSlideDocument } from "@agentpages/deck";
import { DECK, fromBase64, type Op, SLIDE } from "@agentpages/protocol";
import type { Ports, Renderer } from "@agentpages/server";
import { slidesType } from "@agentpages/slides";
import { expect } from "vitest";
import * as Y from "yjs";
import { counter } from "./bridge.ts";
import { deckEdit, deckOps, type DeckSaid } from "./slides.ts";
import { ADVERTISED, call, HTML, inTurn, op, PAGE, publishing, share, type World, world } from "./store.ts";

export const CAPABILITY = {
  ...ADVERTISED,
  limits: { ...ADVERTISED.limits, maxSchemaBytes: 100_000, syncIntervalMs: 5000 },
  state: { maxDocumentBytes: 1_000_000, maxUpdateBytes: 1_000_000, maxLiveBytes: 10_000_000, maxOpsPerCommit: 100, liveChanges: true, models: [DECK, SLIDE] },
  files: { maxFileBytes: 100_000 },
};

const DOCUMENTS = { deck: createDeckDocument({ maxSlides: 101, maxStyles: 100 }), slide: createSlideDocument({ maxElements: 1000 }) };

/** What a Store needs to have decks. */
export const DECK_PORTS: Required<Pick<Ports, "models" | "decks">> = {
  models: new Map([
    [DECK, DOCUMENTS.deck.model],
    [SLIDE, DOCUMENTS.slide.model],
  ]),
  decks: createDeckEditor(DOCUMENTS),
};

interface StoredFile {
  id: string;
  mimeType: string;
  text: string;
}

/** A page of the type of slides in a real Store, as an agent has it. */
export interface StoredDeck {
  target: World;
  url: string;
  commit: (...ops: Op[]) => Promise<void>;
  /** Edits what the slides share, as someone who has all of it. */
  edit: (...ops: Parameters<typeof deckEdit>[0]["ops"]) => Promise<void>;
  putFile: (file: StoredFile) => Promise<void>;
}

export interface DeckToStore extends DeckSaid {
  /** Without any, nobody wrote the deck yet. */
  html?: string;
  files?: StoredFile[];
  /** Without one the Store has no browser. */
  renderer?: Renderer;
}

const succeeding = async (target: World, request: [string, unknown]): Promise<void> => {
  expect(await call(target, request)).toMatchObject({ kind: "result" });
};

const PUBLISHED: [string, unknown][] = [
  ["types_publish", { ...slidesType(HTML), opId: op(8), baseVersion: 0 }],
  ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 1 }), content: { kind: "type", typeId: "slides", typeVersion: 1 } }],
];

const deckPage = async (seen: Pick<Ports, "renderer">): Promise<Pick<StoredDeck, "target" | "url">> => {
  const target = world({ ports: { ...DECK_PORTS, ...seen }, config: { capability: CAPABILITY } });
  await inTurn(PUBLISHED, (request) => succeeding(target, request));
  return { target, url: await share(target) };
};

/** A copy of what the slides share, from the ops that wrote it. */
const sharedIn = (ops: readonly Op[]): Y.Doc => {
  const yjs = new Y.Doc();
  for (const one of ops) if (one.op === "merge" && one.collection === DECK) Y.applyUpdate(yjs, fromBase64(one.update));
  return yjs;
};

/** Publishes a deck from HTML, with its files. */
export const storeDeck = async ({ html, files = [], renderer, ...said }: DeckToStore): Promise<StoredDeck> => {
  const page = await deckPage(renderer === undefined ? {} : { renderer });
  const opIds = counter();
  const opId = (): string => op(100 + opIds());
  const commit: StoredDeck["commit"] = (...ops) => succeeding(page.target, ["state_commit", { pageId: PAGE, scope: "page", opId: opId(), ops }]);
  const putFile: StoredDeck["putFile"] = ({ id, mimeType, text }) => succeeding(page.target, ["files_put", { pageId: PAGE, opId: opId(), id, name: id, mimeType, blob: btoa(text) }]);
  await inTurn(files, putFile);
  const written = html === undefined ? [] : deckOps(html, said);
  if (written.length > 0) await commit(...written);
  const yjs = sharedIn(written);
  return { ...page, commit, putFile, edit: (...ops) => commit(deckEdit({ yjs, ops })) };
};
