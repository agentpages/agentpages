import { redo, undo } from "@tiptap/y-tiptap";
import { baseKeymap } from "prosemirror-commands";
import { undoInputRule } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import type { Command, Plugin } from "prosemirror-state";
import { commandOf } from "./edits.js";
import { breakLine, enter } from "./enter.js";
import { indent, outdent } from "./indent.js";
import { tick, toggleKind, toggleWords } from "./kinds.js";
import { makePlain } from "./plain.js";

const undoOwn: Command = (state) => undo(state) === true;

const redoOwn: Command = (state) => redo(state) === true;

const WORDS: Record<string, Command> = {
  "Mod-b": toggleWords("bold"),
  "Mod-i": toggleWords("italic"),
  "Mod-e": toggleWords("code"),
  "Shift-Mod-x": toggleWords("strike"),
};

const KINDS: Record<string, Command> = {
  "Mod-Alt-0": commandOf(toggleKind("paragraph")),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((level) => [`Mod-Alt-${level}`, commandOf(toggleKind("heading", { level }))])),
  "Shift-Mod-7": commandOf(toggleKind("ordered")),
  "Shift-Mod-8": commandOf(toggleKind("bullet")),
  "Shift-Mod-9": commandOf(toggleKind("check")),
};

/** What the keys of the editor do. */
export const keys = (): Plugin[] => [
  keymap({ ...WORDS, ...KINDS, Backspace: undoInputRule, "Mod-z": undoOwn, "Mod-y": redoOwn, "Shift-Mod-z": redoOwn }),
  keymap({
    Enter: commandOf(enter),
    "Shift-Enter": commandOf(breakLine),
    "Mod-Enter": commandOf(tick),
    Backspace: commandOf(makePlain),
    Tab: commandOf(indent),
    "Shift-Tab": commandOf(outdent),
  }),
  keymap(baseKeymap),
];
