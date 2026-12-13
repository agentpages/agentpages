import { DECK, SLIDE, UI_INITIALIZE } from "@agentpages/protocol";
import { mountSlidesView } from "@agentpages/slides";
import { bench, initialized, STATELESS } from "./client.ts";
import type { Heard } from "./fake-host.ts";
import { layOut } from "./layout.ts";
import { inside, openStoredView, type OpenView, type Viewing as PageViewing } from "./opened-view.ts";
import { type DeckToStore, storeDeck, type StoredDeck } from "./stored-deck.ts";

/** A deck in a real Store, open in the view of someone who reads it. */
export interface ViewedDeck extends StoredDeck, OpenView {}

/** Opens a view of a deck and resolves once it shows. */
export const openStored = async (stored: StoredDeck, viewing: PageViewing = {}): Promise<ViewedDeck> => {
  const view = await openStoredView(stored, { mount: mountSlidesView, models: [DECK, SLIDE], ...viewing });
  const edit: StoredDeck["edit"] = async (...ops) => {
    await stored.edit(...ops);
    await view.pass();
  };
  return { ...stored, ...view, edit };
};

export interface Viewing extends DeckToStore, PageViewing {}

/** Stores a deck and opens a view of it. */
export const viewDeck = async ({ refuses, leaves, lacks, access, ...deck }: Viewing = {}): Promise<ViewedDeck> => {
  layOut();
  return openStored(await storeDeck(deck), { refuses, leaves, lacks, access });
};

/** Asks the view of a host without state, which has no deck to show. */
export const askWithoutDeck = async (method: string, params: object): Promise<Heard> => {
  const { host, ports } = bench();
  const mounting = mountSlidesView(document.createElement("div"), ports);
  await host.answer(UI_INITIALIZE, initialized(STATELESS));
  await mounting;
  return host.ask(method, params);
};

/** The slide on the stage, or in a small picture of the strip. */
export const sectionIn = (deck: ViewedDeck, box = ".box"): HTMLElement => {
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
