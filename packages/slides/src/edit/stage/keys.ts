import type { Point } from "../../arrange/geometry/area.js";
import type { SelectionCommand } from "./commands.js";
import type { WalkStep } from "./walk.js";

/** Where keys lead a selection. Mod is ⌘ or Ctrl. */
const WALKS: Readonly<Record<string, WalkStep>> = { "Mod+a": "all", Tab: "next", "Shift+Tab": "previous", Enter: "in", Escape: "out" };

/** What keys do to what is selected. */
const COMMANDS: Readonly<Record<string, SelectionCommand>> = {
  "Mod+g": "group",
  "Mod+Shift+g": "ungroup",
  "Mod+d": "duplicate",
  Delete: "delete",
  Backspace: "delete",
  "Mod+BracketRight": "forward",
  "Mod+BracketLeft": "back",
  "Mod+Shift+BracketRight": "front",
  "Mod+Shift+BracketLeft": "rear",
};

/** What keys do wherever the focus is. */
const ANYWHERE: Readonly<Record<string, "undo" | "redo">> = { "Mod+z": "undo", "Mod+Shift+z": "redo", "Mod+y": "redo" };

type Key = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">;

/** A bracket is named by where it is, as Shift makes another sign of it. */
const nameOfKey = ({ key, code }: Key): string => (code.startsWith("Bracket") ? code : key.length === 1 ? key.toLowerCase() : key);

const chordOf = (key: Key): string => `${key.ctrlKey || key.metaKey ? "Mod+" : ""}${key.altKey ? "Alt+" : ""}${key.shiftKey ? "Shift+" : ""}${nameOfKey(key)}`;

export const walkOf = (key: Key): WalkStep | undefined => WALKS[chordOf(key)];

export const commandOf = (key: Key): SelectionCommand | undefined => COMMANDS[chordOf(key)];

export const turnOf = (key: Key): "undo" | "redo" | undefined => ANYWHERE[chordOf(key)];

const ARROWS: Readonly<Record<string, Point>> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };

export const isArrow = ({ key }: Pick<KeyboardEvent, "key">): boolean => key in ARROWS;

/** How far an arrow moves something, in px of the slide. */
export const nudgeOf = ({ key, shiftKey, ctrlKey, metaKey, altKey }: Key): Point | undefined => {
  const way = ARROWS[key];
  if (way === undefined || ctrlKey || metaKey || altKey) return undefined;
  const far = shiftKey ? 10 : 1;
  return { x: way.x * far, y: way.y * far };
};
