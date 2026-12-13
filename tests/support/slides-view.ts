import { serve, type StoreLink } from "@agentpages/host";
import { PROTOCOL_VERSION } from "@agentpages/protocol";
import { mountSlidesView } from "@agentpages/slides";
import { onTestFinished, vi } from "vitest";
import { counter, type ManualTimers, manualTimers, portPair } from "./bridge.ts";
import { failed, settle } from "./host.ts";
import { layOut, resized } from "./layout.ts";
import { seeded } from "./random.ts";
import { uuid } from "./store.ts";
import { CAPABILITY, type DeckToStore, storeDeck, type StoredDeck } from "./stored-deck.ts";

type Denial = Parameters<typeof failed>[0];

/** A deck in a real Store, open in the view of someone who reads it. */
export interface ViewedDeck extends StoredDeck {
  element: HTMLElement;
  timers: ManualTimers;
  /** The methods that the Store fails at. A test changes them. */
  refused: Set<string>;
  /** Why the Store takes nothing by a method, whenever it is asked. A test changes them. */
  denied: Map<string, Denial>;
  /** Lets the Store answer what it left waiting. */
  answer: () => void;
  /** What the view asked of the Store, by method. */
  asked: string[];
  /** The links that the view asked the host to open. */
  links: string[];
  /** Lets some time pass, and everything on its way arrive. */
  pass: (ms?: number) => Promise<void>;
}

/** How many requests of a view have no answer yet. */
interface Waiting {
  count: number;
}

/** The methods that the Store answers only once it is let. */
interface Late {
  methods: readonly string[];
  answered: Promise<void>;
}

const linkTo = ({ target }: StoredDeck, { refused, denied, asked, waiting, late }: Pick<ViewedDeck, "refused" | "denied" | "asked"> & { waiting: Waiting; late: Late }): StoreLink => {
  const principal = { kind: "viewer", subject: "reader" } as const;
  return {
    host: (request) => target.host({ ...request, principal }),
    view: async (request) => {
      asked.push(request.method);
      if (late.methods.includes(request.method)) await late.answered;
      waiting.count += 1;
      const denial = denied.get(request.method) ?? (refused.has(request.method) ? "Internal" : undefined);
      const answer = denial === undefined ? await target.view({ ...request, principal }) : failed(denial);
      waiting.count -= 1;
      return answer;
    },
  };
};

/** Lets messages go back and forth between the view, its host and the Store, until a while after the last answer. */
const settled = async (waiting: Waiting, rounds = 30): Promise<void> => {
  await settle();
  if (waiting.count > 0) await settled(waiting);
  else if (rounds > 0) await settled(waiting, rounds - 1);
};

/** Takes away at the end of the test what a view listens to on the document, as closing its page does. */
const forgetListeners = (): void => {
  const added = vi.spyOn(document, "addEventListener");
  onTestFinished(() => {
    for (const [type, listener] of added.mock.calls) document.removeEventListener(type, listener);
    added.mockRestore();
  });
};

const placed = (): HTMLElement => {
  const element = document.createElement("div");
  document.body.append(element);
  onTestFinished(() => { element.remove(); });
  return element;
};

/** Opens a view of a deck and resolves once it shows. Each `person` who has it open is another number. `refuses` is what the Store fails at from the start, `leaves` what it answers only once it is let, and `lacks` what its host does not have. */
export const openStored = async (stored: StoredDeck, { refuses, leaves = [], lacks, access = "read", person = 1 }: Pick<Viewing, "refuses" | "leaves" | "lacks" | "access"> & { person?: number } = {}): Promise<ViewedDeck> => {
  forgetListeners();
  const [opIds, waiting, near, far] = [counter(), { count: 0 }, ...portPair()];
  const kept = { refused: new Set(refuses), denied: new Map<string, Denial>(), asked: new Array<string>(), links: new Array<string>(), timers: manualTimers(), element: placed() };
  const late = { methods: leaves, answer: (): void => {}, answered: Promise.resolve() };
  late.answered = new Promise((resolve) => { late.answer = resolve; });
  const ports = { timers: kept.timers, random: seeded(person) };
  const on: Parameters<typeof serve>[0]["on"] = (event) => {
    if (event.kind === "link") kept.links.push(event.url);
  };
  const { files, ...others } = CAPABILITY;
  const capability = { version: PROTOCOL_VERSION, ...others, ...(lacks !== "files" && { files }) };
  serve({ url: stored.url, version: 1, capability, access, link: linkTo(stored, { ...kept, waiting, late }), on, intervalMs: 100 }, { ...ports, port: far, id: counter("host-") });
  await mountSlidesView(kept.element, { ...ports, port: near, clock: { now: () => 0 }, opId: () => uuid(person * 1000 + opIds()), report: (error) => { throw error; } });
  await settled(waiting);
  resized();
  const pass = async (ms = 100): Promise<void> => {
    kept.timers.advance(ms);
    await settled(waiting);
  };
  const edit: StoredDeck["edit"] = async (...ops) => {
    await stored.edit(...ops);
    await pass();
  };
  return { ...stored, ...kept, answer: late.answer, pass, edit };
};

export interface Viewing extends DeckToStore {
  refuses?: string[] | undefined;
  leaves?: string[] | undefined;
  /** What the host does not have. */
  lacks?: "files" | undefined;
  /** What the person may do to the page. */
  access?: "read" | "write" | undefined;
}

/** Stores a deck and opens a view of it. */
export const viewDeck = async ({ refuses, leaves, lacks, access, ...deck }: Viewing = {}): Promise<ViewedDeck> => {
  layOut();
  return openStored(await storeDeck(deck), { refuses, leaves, lacks, access });
};

/** The one element that a selector finds. */
export const inside = (element: Element, selector: string): HTMLElement => {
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

/** The one element on the slide that a selector finds. */
export const onSlideIn = (deck: ViewedDeck, selector: string): HTMLElement => inside(sectionIn(deck), selector);

/** What a slide is drawn as, without the ids of its elements. */
export const drawnIn = (deck: ViewedDeck, box?: string): string => sectionIn(deck, box).innerHTML.replaceAll(/ data-element="[^"]*"/gu, "");

/** What the one slide of a deck is drawn as, from the HTML that its elements were written in. */
export const drawnFrom = async (html: string, said: Viewing = {}): Promise<string> => drawnIn(await viewDeck({ html: `<section>${html}</section>`, ...said }));

const rounded = (text: string): string => text.replaceAll(/\d+\.\d+/gu, (number) => String(Math.round(Number(number) * 100) / 100));

const looseIn = (element: Element): string[] => [...element.childNodes].flatMap((node) => (node instanceof Text ? [node.data] : []));

/** What the charts and lines of a slide are drawn of: the tag of each part, its attributes, and what it says. Then any words that are in no part. */
export const partsIn = (deck: ViewedDeck, box?: string): string[] => {
  const drawn = sectionIn(deck, box);
  const parts = [...drawn.querySelectorAll(":is(chart, line) svg :is(text, rect, path, line, circle), :is(chart, line) > p")];
  const said = parts.map((part) => [part.localName, ...[...part.attributes].map(({ name, value }) => `${name}=${rounded(value)}`), part.textContent].join(" ").trim());
  return [...said, ...[...drawn.querySelectorAll(":is(chart, line), :is(chart, line) :is(svg, g)")].flatMap(looseIn)];
};

/** The parts of the charts and lines of a slide, from the HTML that its elements were written in. */
export const partsFrom = async (html: string): Promise<string[]> => partsIn(await viewDeck({ html: `<section>${html}</section>` }));

/** Four slides with a heading each, and some words more on the second. */
export const FOUR = "<section><h1>One</h1></section><section><p>small</p><h2>Two <b>b</b></h2></section><section><p>Three\nlines</p></section><section></section>";

/** Presses a key on whatever has the focus, and resolves with whether the view took it. */
export const press = (key: string, held: KeyboardEventInit = {}): boolean => !(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...held }));

/** Where a person is: `2 / 4`, with what the view is doing. */
export const placeIn = ({ element }: ViewedDeck): string => `${inside(element, ".count").textContent} ${String(inside(element, ".screen").dataset.mode)}`;

/** A button by its name. */
export const buttonIn = ({ element }: ViewedDeck, name: string): HTMLButtonElement => {
  const found = [...element.querySelectorAll("button")].find((button) => button.getAttribute("aria-label")?.startsWith(name) === true);
  if (found === undefined) throw new Error(`There is no button ${name}.`);
  return found;
};

/** What the strip has, in order: the titles, and the slides by what a screen reader is told of them. */
export const stripOf = ({ element }: ViewedDeck): string[] => [...element.querySelectorAll(".strip ol > *")].map((item) => item.querySelector("button")?.getAttribute("aria-label") ?? `# ${item.textContent}`);
