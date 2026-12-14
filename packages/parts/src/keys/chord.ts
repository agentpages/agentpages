import type { Point } from "../arrange/geometry/area.js";

export type KeyPress = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">;

/** A bracket, and a digit with Shift, are named by where they are, as Shift makes another sign of them on each keyboard. */
const nameOfKey = ({ key, code, shiftKey }: KeyPress): string => {
  if (code.startsWith("Bracket")) return code;
  if (shiftKey && code.startsWith("Digit")) return code.slice(5);
  return key.length === 1 ? key.toLowerCase() : key;
};

/** Keys by their names, such as `Mod+Shift+z`. Mod is ⌘ or Ctrl. */
export const chordOf = (key: KeyPress): string => `${key.ctrlKey || key.metaKey ? "Mod+" : ""}${key.altKey ? "Alt+" : ""}${key.shiftKey ? "Shift+" : ""}${nameOfKey(key)}`;

const ARROWS: Readonly<Record<string, Point>> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };

export const isArrow = ({ key }: Pick<KeyboardEvent, "key">): boolean => key in ARROWS;

/** How far an arrow moves something, in px of the drawing. */
export const nudgeOf = ({ key, shiftKey, ctrlKey, metaKey, altKey }: KeyPress): Point | undefined => {
  const way = ARROWS[key];
  if (way === undefined || ctrlKey || metaKey || altKey) return undefined;
  const far = shiftKey ? 10 : 1;
  return { x: way.x * far, y: way.y * far };
};
