import { vi } from "vitest";

/** A place on a slide, in px of the slide. */
export interface Area {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** How large the stage, each small slide and the canvas of a board are. A test changes them and calls `resized`. */
export const room = { stage: { width: 960, height: 540 }, thumb: { width: 192, height: 108 }, canvas: { width: 1000, height: 600 } };

/** Where elements are that a browser lays out in a flow, by their ids. A test says it. */
export const laid = new Map<string, Area>();

const NOTHING: Area = { left: 0, top: 0, width: 0, height: 0 };

const px = (value: string): number => Number(value.replace("px", ""));

/** The slide that something is in, at its full size. */
const hostOf = (element: Element): HTMLElement | undefined => {
  const root = element.getRootNode();
  return root instanceof ShadowRoot && root.host instanceof HTMLElement ? root.host : undefined;
};

const canvasOf = (element: Element): { width: number; height: number } => {
  const screen = element.closest<HTMLElement>(".screen, .inspected, .sheets");
  return { width: Number(screen?.style.getPropertyValue("--slide-width")), height: Number(screen?.style.getPropertyValue("--slide-height")) };
};

/** The parts of a drawing have no box of their own. */
const hasBox = (element: Element): element is HTMLElement | SVGElement => element instanceof HTMLElement || (element instanceof SVGElement && Object.hasOwn(element.dataset, "element"));

/** What is pinned is where it says, in whatever it is in. All else begins where that does and has no size. */
const areaOf = (element: Element | null, host: HTMLElement): Area => {
  if (element === null) return NOTHING;
  if (element.localName === "section") return { ...NOTHING, ...canvasOf(host) };
  const said = hasBox(element) ? laid.get(element.dataset.element ?? "") : undefined;
  if (said !== undefined) return said;
  const around = areaOf(element.parentElement, host);
  if (!hasBox(element)) return { ...around, width: 0, height: 0 };
  const { left, top, width, height, marginLeft, marginTop } = element.style;
  return { left: around.left + px(left) + px(marginLeft), top: around.top + px(top) + px(marginTop), width: px(width), height: px(height) };
};

/** The strip shows its lines one under the other, each 90 px high with 10 px between. */
const stripRectOf = (element: Element): DOMRect => {
  if (element.matches(".strip")) return new DOMRect(0, 0, 200, 400);
  const lines = element.matches(".strip li") ? [...(element.parentElement?.children ?? [])] : [];
  return lines.includes(element) ? new DOMRect(0, lines.indexOf(element) * 100, 200, 90) : new DOMRect();
};

const rectOf = (element: Element): DOMRect => {
  const host = hostOf(element);
  if (element.matches(".overlay")) return new DOMRect(50, 70);
  if (host === undefined) return stripRectOf(element);
  const [scale, { left, top, width, height }] = [Number(host.style.getPropertyValue("--scale")), areaOf(element, host)];
  return new DOMRect(50 + left * scale, 70 + top * scale, width * scale, height * scale);
};

/** Words on a board, in letters that are half as wide as they are large, of which a line has as many as there is room for. */
const wordsOn = (words: HTMLElement): { width: number; height: number } => {
  const [size, letters] = [px(words.style.fontSize), words.textContent.length];
  return { width: px(words.style.width), height: Math.ceil((letters * size) / 2 / px(words.style.width)) * size * 1.3 };
};

/** How wide the longest of some words is. */
function longest(this: HTMLElement): number {
  return Math.max(...this.textContent.split(" ").map((word) => (word.length * px(this.style.fontSize)) / 2));
}

const roomOf = (element: Element): { width: number; height: number } => {
  if (element.matches(".box, .inspected")) return room.stage;
  if (element.matches(".canvas")) return room.canvas;
  if (element instanceof HTMLElement && element.matches(".words")) return wordsOn(element);
  if (element.matches(".thumb")) return room.thumb;
  if (element.matches(".slide")) return canvasOf(element);
  const host = hostOf(element);
  return host === undefined ? NOTHING : areaOf(element, host);
};

const watched = new Set<{ targets: Set<Element>; changed: ResizeObserverCallback; observer: ResizeObserver }>();

class Observer implements ResizeObserver {
  readonly #held: { targets: Set<Element>; changed: ResizeObserverCallback; observer: ResizeObserver };

  constructor(changed: ResizeObserverCallback) {
    this.#held = { targets: new Set(), changed, observer: this };
    watched.add(this.#held);
  }

  observe(target: Element): void {
    this.#held.targets.add(target);
  }

  unobserve(target: Element): void {
    this.#held.targets.delete(target);
  }

  disconnect(): void {
    watched.delete(this.#held);
  }
}

/** Everything whose size is watched. */
export const watchedElements = (): Element[] => [...watched].flatMap(({ targets }) => Array.from(targets));

const entryOf = (target: Element): ResizeObserverEntry => ({ target, contentRect: new DOMRect(0, 0, roomOf(target).width, roomOf(target).height), borderBoxSize: [], contentBoxSize: [], devicePixelContentBoxSize: [] });

/** Tells everyone who watches the size of something, as a browser does after it laid out a page. */
export const resized = (): void => {
  for (const { targets, changed, observer } of watched) changed(Array.from(targets, entryOf), observer);
};

const sized = (name: "clientWidth" | "offsetWidth" | "clientHeight" | "offsetHeight", side: "width" | "height"): void => {
  Object.defineProperty(HTMLElement.prototype, name, {
    configurable: true,
    get(this: HTMLElement) {
      return roomOf(this)[side];
    },
  });
};

/** What was scrolled into view and how, in order. */
export const scrolledTo: [Element, unknown][] = [];

function measured(this: Element): DOMRect {
  return rectOf(this);
}

/** Gives jsdom, which lays nothing out, the layout of what is pinned on a slide, and the bytes that the Store runs on. */
export const layOut = (): void => {
  vi.stubGlobal("Uint8Array", Object.getPrototypeOf(Buffer));
  vi.stubGlobal("ResizeObserver", Observer);
  watched.clear();
  laid.clear();
  scrolledTo.length = 0;
  Object.defineProperty(document, "fullscreenElement", { configurable: true, value: null });
  Element.prototype.getBoundingClientRect = measured;
  Element.prototype.scrollIntoView = function scroll(this: Element, how?: unknown) {
    scrolledTo.push([this, how]);
  };
  Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, get: longest });
  Element.prototype.setPointerCapture = () => {};
  sized("clientWidth", "width");
  sized("offsetWidth", "width");
  sized("clientHeight", "height");
  sized("offsetHeight", "height");
};
