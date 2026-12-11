import { redo, undo } from "@tiptap/y-tiptap";
import type { Command } from "prosemirror-state";
import { align, duplicate, move } from "./arrange.js";
import { commandOf } from "./edits.js";
import { toggleKind } from "./kinds.js";
import { toggleHighlight, toggleWords } from "./styles.js";

const undoOwn: Command = (state) => undo(state) === true;

const redoOwn: Command = (state) => redo(state) === true;

/** The keys that undo, style words, make blocks of a kind, and move them. */
export const SHORTCUTS: Record<string, Command> = {
  "Mod-z": undoOwn,
  "Mod-y": redoOwn,
  "Shift-Mod-z": redoOwn,
  "Mod-b": toggleWords("bold"),
  "Mod-i": toggleWords("italic"),
  "Mod-u": toggleWords("underline"),
  "Mod-e": toggleWords("code"),
  "Shift-Mod-h": commandOf(toggleHighlight),
  "Shift-Mod-x": toggleWords("strike"),
  "Mod-Alt-0": commandOf(toggleKind("paragraph")),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((level) => [`Mod-Alt-${level}`, commandOf(toggleKind("heading", { level }))])),
  "Shift-Mod-7": commandOf(toggleKind("ordered")),
  "Shift-Mod-8": commandOf(toggleKind("bullet")),
  "Shift-Mod-9": commandOf(toggleKind("check")),
  "Shift-Alt-ArrowUp": commandOf(move("up")),
  "Shift-Alt-ArrowDown": commandOf(move("down")),
  "Mod-d": commandOf(duplicate),
  "Shift-Mod-l": commandOf(align("left")),
  "Shift-Mod-e": commandOf(align("center")),
  "Shift-Mod-r": commandOf(align("right")),
};
