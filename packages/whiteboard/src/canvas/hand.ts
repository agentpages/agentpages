import type { BoardPoint } from "@agentpages/protocol";
import type { Motion } from "./camera.js";

/** How much a px of a pinch or of a wheel with Ctrl changes the size, and the most that one turn of a wheel counts. */
const [PER_PX, MOST_PX] = [0.01, 24];

/** How many px a wheel goes that counts in lines. */
const LINE = 18;

type Pressed = ReadonlyMap<number, BoardPoint>;

const spotOf = ({ clientX, clientY }: MouseEvent): BoardPoint => ({ x: clientX, y: clientY });

const wheeled = (event: WheelEvent): Motion => {
  const [from, unit] = [spotOf(event), event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE : 1];
  const [across, down] = [event.deltaX * unit, event.deltaY * unit];
  if (!event.ctrlKey && !event.metaKey) return { from, to: { x: from.x - across, y: from.y - down }, by: 1 };
  return { from, to: from, by: Math.exp(-Math.max(-MOST_PX, Math.min(MOST_PX, down)) * PER_PX) };
};

const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

/** The middle of what is pressed, and how far from it that is. */
const gripOf = (pressed: Pressed): { middle: BoardPoint; spread: number } => {
  const spots = [...pressed.values()];
  const middle = { x: mean(spots.map(({ x }) => x)), y: mean(spots.map(({ y }) => y)) };
  return { middle, spread: mean(spots.map(({ x, y }) => Math.hypot(x - middle.x, y - middle.y))) };
};

const between = (before: Pressed, after: Pressed): Motion => {
  const [was, is] = [gripOf(before), gripOf(after)];
  return { from: was.middle, to: is.middle, by: was.spread > 0 && is.spread > 0 ? is.spread / was.spread : 1 };
};

/** What Safari tells of a pinch on a trackpad. Others tell it as a wheel with Ctrl. */
interface SafariPinch extends MouseEvent {
  /** How many times as far the fingers are apart as when they began. */
  scale: number;
}

declare global {
  interface HTMLElementEventMap {
    gesturestart: SafariPinch;
    gesturechange: SafariPinch;
  }
}

export interface HandPorts {
  move: (motion: Motion) => void;
  /** Whether the left button or one finger takes hold of the board. The middle button and two fingers always do. */
  holds: () => boolean;
  /** Called when two fingers take hold of the board, where one did something else. */
  took: () => void;
}

/** What is pressed on an element, and whether that moves the board. */
class Hand {
  readonly #element: HTMLElement;
  readonly #ports: HandPorts;
  #pressed: Pressed = new Map();
  #isHeld = false;

  constructor(element: HTMLElement, ports: HandPorts) {
    this.#element = element;
    this.#ports = ports;
  }

  follow(): void {
    const element = this.#element;
    element.addEventListener("pointerdown", this.#press);
    element.addEventListener("pointermove", this.#drag);
    element.addEventListener("pointerup", this.#release);
    element.addEventListener("pointercancel", this.#release);
    element.addEventListener("mousedown", (event) => {
      if (event.button === 1) event.preventDefault();
    });
    this.#followPinch();
  }

  readonly #press = (event: PointerEvent): void => {
    if (event.button > 1) return;
    this.#pressed = new Map([...this.#pressed, [event.pointerId, spotOf(event)]]);
    const isPinch = this.#pressed.size > 1;
    if (!this.#isHeld && isPinch) this.#ports.took();
    this.#hold(this.#isHeld || isPinch || event.button === 1 || this.#ports.holds());
    if (this.#isHeld) this.#element.setPointerCapture(event.pointerId);
  };

  readonly #drag = (event: PointerEvent): void => {
    if (!this.#pressed.has(event.pointerId)) return;
    const now = new Map([...this.#pressed, [event.pointerId, spotOf(event)]]);
    if (this.#isHeld) this.#ports.move(between(this.#pressed, now));
    this.#pressed = now;
  };

  readonly #release = ({ pointerId }: PointerEvent): void => {
    this.#pressed = new Map([...this.#pressed].filter(([id]) => id !== pointerId));
    this.#hold(this.#isHeld && this.#pressed.size > 0);
  };

  #hold(isHeld: boolean): void {
    this.#isHeld = isHeld;
    this.#element.toggleAttribute("data-held", isHeld);
  }

  /** Two fingers on a screen are a pinch for Safari too, but those are followed as pointers. */
  #followPinch(): void {
    let reached = 1;
    this.#element.addEventListener("gesturestart", (event) => {
      event.preventDefault();
      reached = event.scale;
    });
    this.#element.addEventListener("gesturechange", (event) => {
      event.preventDefault();
      if (this.#pressed.size === 0) this.#ports.move({ from: spotOf(event), to: spotOf(event), by: event.scale / reached });
      reached = event.scale;
    });
  }
}

/** Follows a wheel, a pinch, two fingers, and a drag that takes hold of the board. */
export const followHand = (element: HTMLElement, ports: HandPorts): void => {
  element.addEventListener("wheel", (event) => {
    event.preventDefault();
    ports.move(wheeled(event));
  }, { passive: false });
  new Hand(element, ports).follow();
};
