import { chordOf, type KeyPress } from "@agentpages/parts";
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

export const walkOf = (key: KeyPress): WalkStep | undefined => WALKS[chordOf(key)];

export const commandOf = (key: KeyPress): SelectionCommand | undefined => COMMANDS[chordOf(key)];

export const turnOf = (key: KeyPress): "undo" | "redo" | undefined => ANYWHERE[chordOf(key)];
