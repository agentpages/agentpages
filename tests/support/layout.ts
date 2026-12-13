import { vi } from "vitest";

interface Area {
  width: number;
  height: number;
}

/** How large the canvas of a board is. A test changes it and calls `resized`. */
export const room = { canvas: { width: 1000, height: 600 } };

const NOTHING: Area = { width: 0, height: 0 };

const px = (value: string): number => Number(value.replace("px", ""));

const rectOf = (element: Element): DOMRect => (element.matches(".overlay") ? new DOMRect(50, 70) : new DOMRect());

/** Words on a board, in letters that are half as wide as they are large, of which a line has as many as there is room for. */
const wordsOn = (words: HTMLElement): Area => {
  const [size, letters] = [px(words.style.fontSize), words.textContent.length];
  return { width: px(words.style.width), height: Math.ceil((letters * size) / 2 / px(words.style.width)) * size * 1.3 };
};

/** How wide the longest of some words is. */
function longest(this: HTMLElement): number {
  return Math.max(...this.textContent.split(" ").map((word) => (word.length * px(this.style.fontSize)) / 2));
}

const roomOf = (element: Element): Area => {
  if (element.matches(".canvas")) return room.canvas;
  if (element instanceof HTMLElement && element.matches(".words")) return wordsOn(element);
  return NOTHING;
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

function measured(this: Element): DOMRect {
  return rectOf(this);
}

/** Gives jsdom, which lays nothing out, the layout of a board, and the bytes that the Store runs on. */
export const layOut = (): void => {
  vi.stubGlobal("Uint8Array", Object.getPrototypeOf(Buffer));
  vi.stubGlobal("ResizeObserver", Observer);
  watched.clear();
  Element.prototype.getBoundingClientRect = measured;
  Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, get: longest });
  Element.prototype.setPointerCapture = () => {};
  sized("clientWidth", "width");
  sized("offsetWidth", "width");
  sized("clientHeight", "height");
  sized("offsetHeight", "height");
};
