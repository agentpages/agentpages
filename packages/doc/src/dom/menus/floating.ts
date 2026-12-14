import { make } from "./make.js";

const GAP = 8;

/** A length of CSS as a number of pixels. */
export const pixels = (length: string): number => Number(length.replace("px", ""));

/** What a floating box is beside. */
export type Beside = Pick<DOMRect, "top" | "bottom" | "left">;

/** A box over the document. */
export interface Floating {
  element: HTMLElement;
  isShown: () => boolean;
  /** Shows it above or below something, wherever there is room. */
  show: (beside: Beside, side?: "above" | "below") => void;
  hide: () => void;
  remove: () => void;
}

interface FloatingSetup {
  /** Beside what in the page the box goes. */
  editor: Element;
  attributes: Record<string, string>;
  /** Gives the caret back to the editor. */
  leave: () => void;
}

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** The place in a box that a key goes to, among those there are. */
const placeFor = (key: string, { at, count }: { at: number; count: number }): number | undefined => {
  const ends: Record<string, number> = { Home: 0, End: count - 1 };
  const step = STEPS[key];
  return step === undefined ? ends[key] : (at + step + count) % count;
};

const isTyping = (): boolean => document.activeElement instanceof HTMLInputElement;

/** Arrow keys go from button to button. */
const walk = (element: HTMLElement, event: KeyboardEvent): void => {
  const stops = [...element.querySelectorAll<HTMLElement>("button:not([hidden]), input")].filter((stop) => stop.closest("[hidden]") === null);
  const at = stops.findIndex((stop) => stop === document.activeElement);
  const place = isTyping() && !event.key.endsWith("p") && !event.key.endsWith("n") ? undefined : placeFor(event.key, { at, count: stops.length });
  if (place === undefined) return;
  event.preventDefault();
  stops[place]?.focus();
};

const clamp = (value: number, [least, most]: [number, number]): number => Math.max(least, Math.min(value, most));

const topFor = (beside: Beside, { height, side }: { height: number; side: "above" | "below" | undefined }): number => {
  const [above, below] = [beside.top - height - GAP, beside.bottom + GAP];
  const fits = side === "above" ? above >= GAP : below + height <= innerHeight - GAP;
  if (side === "above") return fits ? above : below;
  return fits || above < GAP ? below : above;
};

/** Makes a box that floats over the document. It takes no focus when it is clicked, and Escape leaves it. */
export const createFloating = ({ editor, attributes, leave }: FloatingSetup): Floating => {
  const element = make("div", { attributes: { class: "floating", ...attributes } });
  element.hidden = true;
  const hide = (): void => {
    element.hidden = true;
  };
  element.addEventListener("mousedown", (event) => {
    if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
  });
  element.addEventListener("keydown", (event) => {
    walk(element, event);
    if (event.key !== "Escape") return;
    hide();
    leave();
  });
  editor.after(element);
  return {
    element,
    isShown: () => !element.hasAttribute("hidden"),
    show: (beside, side) => {
      element.hidden = false;
      const { width, height } = element.getBoundingClientRect();
      const left = clamp(beside.left, [GAP, Math.max(GAP, document.documentElement.clientWidth - width - GAP)]);
      element.style.left = `${left + scrollX}px`;
      element.style.top = `${topFor(beside, { height, side }) + scrollY}px`;
    },
    hide,
    remove: () => {
      element.remove();
    },
  };
};

/** Calls `act` when something outside some elements is pressed, until it is told to stop. */
export const onOutside = (elements: readonly Element[], act: () => void): (() => void) => {
  const pressed = ({ target }: Event): void => {
    if (target instanceof Node && !elements.some((element) => element.contains(target))) act();
  };
  window.addEventListener("pointerdown", pressed);
  return () => {
    window.removeEventListener("pointerdown", pressed);
  };
};

/** Something that can be beside a box in the page: some of the document, from one position to another. */
export const rectBetween = (start: Beside, end: Beside): Beside => ({ top: Math.min(start.top, end.top), bottom: Math.max(start.bottom, end.bottom), left: start.top === end.top ? Math.min(start.left, end.left) : start.left });

/** Listens to some events of a target, until it is told to stop. */
export const listen = (target: EventTarget, handlers: Record<string, (event: Event) => void>): (() => void) => {
  for (const [type, handler] of Object.entries(handlers)) target.addEventListener(type, handler);
  return () => {
    for (const [type, handler] of Object.entries(handlers)) target.removeEventListener(type, handler);
  };
};
