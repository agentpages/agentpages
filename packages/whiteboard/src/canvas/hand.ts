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

/** Follows a wheel, a drag, and two fingers on an element. */
export const followHand = (element: HTMLElement, move: (motion: Motion) => void): void => {
  let pressed: Pressed = new Map();
  const isPressed = (): void => { element.toggleAttribute("data-held", pressed.size > 0); };
  const released = ({ pointerId }: PointerEvent): void => {
    pressed = new Map([...pressed].filter(([id]) => id !== pointerId));
    isPressed();
  };
  element.addEventListener("wheel", (event) => {
    event.preventDefault();
    move(wheeled(event));
  }, { passive: false });
  element.addEventListener("pointerdown", (event) => {
    if (event.button > 1) return;
    element.setPointerCapture(event.pointerId);
    pressed = new Map([...pressed, [event.pointerId, spotOf(event)]]);
    isPressed();
  });
  element.addEventListener("pointermove", (event) => {
    if (!pressed.has(event.pointerId)) return;
    const now = new Map([...pressed, [event.pointerId, spotOf(event)]]);
    move(between(pressed, now));
    pressed = now;
  });
  element.addEventListener("pointerup", released);
  element.addEventListener("pointercancel", released);
  element.addEventListener("mousedown", (event) => {
    if (event.button === 1) event.preventDefault();
  });
};
