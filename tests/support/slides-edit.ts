import { onTestFinished, vi } from "vitest";
import { type Area, laid } from "./layout.ts";
import { inside } from "./opened-view.ts";
import { openStored, sectionIn, type ViewedDeck, type Viewing, viewDeck } from "./slides-view.ts";

interface Point {
  x: number;
  y: number;
}

/** What the browser draws next. */
const frames: FrameRequestCallback[] = [];

/** Draws the next picture. */
export const drawFrame = (): void => {
  for (const draw of frames.splice(0)) draw(0);
};

/** Scrolls up and down. What is no number is 0, as in a browser. */
function scrollBy(this: HTMLElement, ...[, top]: unknown[]): void {
  this.scrollTop += Number.isFinite(top) ? Number(top) : 0;
}

/** What jsdom lacks of a window that a person works in. */
const asWorkedIn = (): void => {
  frames.length = 0;
  vi.stubGlobal("requestAnimationFrame", (draw: FrameRequestCallback) => frames.push(draw));
  vi.stubGlobal("cancelAnimationFrame", (frame: number) => {
    frames.splice(frame - 1, 1, () => {});
  });
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.scrollBy = scrollBy;
  ShadowRoot.prototype.elementFromPoint = () => null;
  onTestFinished(() => { vi.unstubAllGlobals(); });
};

/** A deck that a person may write. */
export const editDeck = (html: string, said: Viewing = {}): Promise<ViewedDeck> => {
  asWorkedIn();
  return viewDeck({ html, access: "write", ...said });
};

/** Two windows in which two people have one deck. Each has what the other did after `meet`. */
export const editTogether = async (html: string): Promise<{ ann: ViewedDeck; ben: ViewedDeck; meet: () => Promise<void> }> => {
  const ann = await editDeck(html);
  const ben = await openStored(ann, { access: "write", person: 2 });
  const meet = async (): Promise<void> => {
    await ann.pass();
    await ben.pass();
    await ann.pass();
  };
  return { ann, ben, meet };
};

/** What stands on the slide itself, or in something on it, by its words. */
export const elementIn = (deck: ViewedDeck, words: string): HTMLElement => {
  const found = [...sectionIn(deck).querySelectorAll<HTMLElement>("[data-element]")].find((element) => element.textContent.trim() === words);
  if (found === undefined) throw new Error(`There is no ${words}.`);
  return found;
};

/** Puts an element at one point of the window, and nothing at any other. */
export const lieAt = (element: Element, { x, y }: Point): void => {
  ShadowRoot.prototype.elementFromPoint = (left, top) => (left === x && top === y ? element : null);
};

/** A box that is pinned, as its HTML, with its words. */
export const boxed = (words: string, look: string): string => `<div style="position:absolute;width:300px;height:200px;${look}"><p>${words}</p></div>`;

/** A slide with two boxes, A and B. */
export const BOXES = `<section>${boxed("A", "left:200px;top:200px")}${boxed("B", "left:800px;top:240px")}</section>`;

/** Says where a browser lays out an element that flows, by its words. */
export const layAt = (deck: ViewedDeck, [words, area]: [string, Area]): void => {
  laid.set(elementIn(deck, words).dataset.element ?? "", area);
};

/** A point of the slide in the window: the mocked stage shows 1920 px in 960, from 50 and 70 on. */
const onSlide = ({ x, y }: Point): Point => ({ x: 50 + x / 2, y: 70 + y / 2 });

type Held = Pick<PointerEventInit, "shiftKey" | "altKey" | "metaKey" | "ctrlKey" | "button" | "pointerType" | "isPrimary" | "pointerId" | "buttons">;

const MOUSE: PointerEventInit = { bubbles: true, composed: true, cancelable: true, pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0 };

/** Something that a pointer does at a point of the window. Returns whether the view left it to the browser. */
export const pointInWindow = (type: string, { on, at, ...held }: Held & { on: Element; at: Point }): boolean => on.dispatchEvent(new PointerEvent(type, { ...MOUSE, clientX: at.x, clientY: at.y, ...held }));

/** Something that a pointer does at a point of the slide. */
export const point = (type: string, { at, ...how }: Held & { on: Element; at: Point }): boolean => pointInWindow(type, { at: onSlide(at), ...how });

const boxOf = (deck: ViewedDeck): HTMLElement => inside(deck.element, ".box");

/** Presses something and takes it to some points of the slide, a picture for each. */
export const pull = (deck: ViewedDeck, { on, path: [from = { x: 0, y: 0 }, ...to], ...held }: Held & { on: Element; path: readonly Point[] }): void => {
  point("pointerdown", { on, at: from, ...held });
  for (const at of to) {
    point("pointermove", { on: boxOf(deck), at, ...held });
    drawFrame();
  }
};

/** Lets go of what is pulled. */
export const letGo = (deck: ViewedDeck): void => {
  point("pointerup", { on: boxOf(deck), at: { x: 0, y: 0 } });
};

export const drag = (deck: ViewedDeck, how: Parameters<typeof pull>[1]): void => {
  pull(deck, how);
  letGo(deck);
};

export const click = (deck: ViewedDeck, { on, ...held }: Held & { on: Element }): void => {
  drag(deck, { on, path: [{ x: 0, y: 0 }], ...held });
};

export const handleIn = ({ element }: ViewedDeck, name: string): HTMLElement => inside(element, `[data-handle="${name}"]`);

/** What is shown over the slide, such as the outlines: where each is in the stage, as `left top width height angle`. */
export const shownOver = ({ element }: ViewedDeck, name: string): string[] =>
  [...element.querySelectorAll<HTMLElement>(`.overlay .${name}`)].filter(({ hidden }) => hidden === false).map(({ style: { transform, width, height } }) => [...transform.matchAll(/-?[\d.]+(?=px|deg)/gu)].map(String).toSpliced(2, 0, width.replace("px", ""), height.replace("px", "")).join(" "));

/** What is said to who does not see the screen. */
export const saidIn = ({ element }: ViewedDeck): string => inside(element, ".said").textContent;

/** What is written of the place of something: `left top width height`, and how it is turned. */
export const placeOf = (deck: ViewedDeck, words: string): string => {
  const { left, top, width, height, transform } = elementIn(deck, words).style;
  return [left, top, width, height, transform].filter((value) => value !== "").join(" ").replaceAll("px", "");
};

/** What is written of something, by name. */
export const lookOf = (deck: ViewedDeck, words: string): Record<string, string> => {
  const { style } = elementIn(deck, words);
  return Object.fromEntries([...style].map((name) => [name, style.getPropertyValue(name)]));
};

/** The words of what stands in something, in order. */
export const wordsIn = (parent: Element): string[] => [...parent.children].map(({ textContent }) => textContent.trim());

/** How many commits the view made. */
export const savedBy = ({ asked }: ViewedDeck): number => asked.filter((method) => method === "agentpages/state/commit").length;

/** A button under the stage, or over the strip. */
export const toolIn = ({ element }: ViewedDeck, name: string): HTMLButtonElement => {
  const found = element.querySelector<HTMLButtonElement>(`.tools button[aria-label="${name}"]`);
  if (found === null) throw new Error(`There is no tool ${name}.`);
  return found;
};

/** Uses the clipboard as a browser does for its keys. Returns whether the view took it. */
export const clip = (deck: ViewedDeck, { type, clipboard }: { type: "copy" | "cut" | "paste"; clipboard: Map<string, string> }): boolean => {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const clipboardData = { setData: (format: string, text: string) => { clipboard.set(format, text); }, getData: (format: string) => clipboard.get(format) ?? "" };
  return !boxOf(deck).dispatchEvent(Object.assign(event, { clipboardData }));
};
