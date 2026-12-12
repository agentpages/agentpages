import { createDeckDocument, createSlideDocument } from "@agentpages/deck";
import { serve, type StoreLink } from "@agentpages/host";
import { DECK, type Op, PROTOCOL_VERSION, SLIDE } from "@agentpages/protocol";
import { mountSlidesView, slidesType } from "@agentpages/slides";
import { expect, onTestFinished } from "vitest";
import { counter, type ManualTimers, manualTimers, portPair } from "./bridge.ts";
import { failed, settle } from "./host.ts";
import { layOut, resized } from "./layout.ts";
import { deckOps, type DeckSaid } from "./slides.ts";
import { ADVERTISED, call, declaring, HTML, inTurn, op, PAGE, publishing, share, uuid, type World, world } from "./store.ts";

const CAPABILITY = {
  ...ADVERTISED,
  limits: { ...ADVERTISED.limits, maxSchemaBytes: 100_000, syncIntervalMs: 5000 },
  state: { maxDocumentBytes: 1_000_000, maxUpdateBytes: 1_000_000, maxLiveBytes: 10_000_000, maxOpsPerCommit: 100, liveChanges: true, models: [DECK, SLIDE] },
  files: { maxFileBytes: 100_000 },
};

const MODELS = new Map([
  [DECK, createDeckDocument({ maxSlides: 100, maxStyles: 100 }).model],
  [SLIDE, createSlideDocument({ maxElements: 1000 }).model],
]);

/** A deck in a real Store, open in the view of someone who reads it. */
export interface ViewedDeck {
  element: HTMLElement;
  timers: ManualTimers;
  /** The methods that the Store does not answer. A test changes them. */
  refused: Set<string>;
  /** What the view asked of the Store, by method. */
  asked: string[];
  /** The links that the view asked the host to open. */
  links: string[];
  commit: (...ops: Op[]) => Promise<void>;
  putFile: (file: { id: string; mimeType: string; text: string }) => Promise<void>;
  /** Lets everything on its way arrive. */
  pass: (ms?: number) => Promise<void>;
}

const succeeding = async (target: World, request: [string, unknown]): Promise<void> => {
  expect(await call(target, request)).toMatchObject({ kind: "result" });
};

const deckPage = async (): Promise<{ target: World; url: string }> => {
  const target = world({ ports: { models: MODELS }, config: { capability: CAPABILITY } });
  const { typeId, ...type } = slidesType(HTML);
  await succeeding(target, ["types_publish", { ...declaring(typeId, 8), ...type }]);
  await succeeding(target, ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 1 }), content: { kind: "type", typeId, typeVersion: 1 } }]);
  return { target, url: await share(target) };
};

const linkTo = (target: World, { refused, asked }: Pick<ViewedDeck, "refused" | "asked">): StoreLink => {
  const principal = { kind: "viewer", subject: "reader" } as const;
  return {
    host: (request) => target.host({ ...request, principal }),
    view: async (request) => {
      asked.push(request.method);
      return refused.has(request.method) ? failed("Unavailable") : target.view({ ...request, principal });
    },
  };
};

/** Lets messages go back and forth between the view, its host and the Store. */
const settled = (rounds = 30): Promise<void> => inTurn(Array.from({ length: rounds }), settle).then(() => {});

export interface Viewing extends DeckSaid {
  /** Without any, nobody wrote the deck yet. */
  html?: string;
  files?: { id: string; mimeType: string; text: string }[];
  /** What the Store refuses from the start. */
  refuses?: string[];
}

/** Opens the view of a deck and resolves once it shows. */
export const viewDeck = async ({ html, files = [], refuses = [], ...said }: Viewing = {}): Promise<ViewedDeck> => {
  layOut();
  const { target, url } = await deckPage();
  const opIds = counter();
  const deck = { refused: new Set(refuses), asked: [] as string[], links: [] as string[], timers: manualTimers(), element: document.createElement("div") };
  const commit: ViewedDeck["commit"] = (...ops) => succeeding(target, ["state_commit", { pageId: PAGE, scope: "page", opId: op(100 + opIds()), ops }]);
  const putFile: ViewedDeck["putFile"] = ({ id, mimeType, text }) => succeeding(target, ["files_put", { pageId: PAGE, opId: op(100 + opIds()), id, name: id, mimeType, blob: btoa(text) }]);
  await inTurn(files, putFile);
  if (html !== undefined) await commit(...deckOps(html, said));
  const [near, far] = portPair();
  const ports = { timers: deck.timers, random: () => 0.5 };
  const on: Parameters<typeof serve>[0]["on"] = (event) => {
    if (event.kind === "link") deck.links.push(event.url);
  };
  serve({ url, version: 1, capability: { version: PROTOCOL_VERSION, ...CAPABILITY }, access: "read", link: linkTo(target, deck), on, intervalMs: 100 }, { ...ports, port: far, id: counter("host-") });
  document.body.append(deck.element);
  onTestFinished(() => { deck.element.remove(); });
  const mounting = mountSlidesView(deck.element, { ...ports, port: near, clock: { now: () => 0 }, opId: () => uuid(opIds()), report: (error) => { throw error; } });
  await mounting;
  await settled();
  resized();
  const pass = async (ms = 100): Promise<void> => {
    deck.timers.advance(ms);
    await settled();
  };
  return { ...deck, commit, putFile, pass };
};

const inside = (element: HTMLElement, selector: string): HTMLElement => {
  const found = element.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`There is no ${selector}.`);
  return found;
};

/** The slide on the stage, or in a small picture of the strip. */
export const sectionIn = (deck: ViewedDeck, box = ".box"): Element => {
  const section = inside(deck.element, `${box} .slide`).shadowRoot?.querySelector("section");
  if (section === null || section === undefined) throw new Error("There is no slide.");
  return section;
};

/** What a slide is drawn as, without the ids of its elements. */
export const drawnIn = (deck: ViewedDeck, box?: string): string => sectionIn(deck, box).innerHTML.replaceAll(/ data-element="[^"]*"/gu, "");
