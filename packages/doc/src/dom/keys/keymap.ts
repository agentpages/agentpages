import { baseKeymap, toggleMark } from "prosemirror-commands";
import { redo, undo } from "prosemirror-history";
import { undoInputRule } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import type { Plugin } from "prosemirror-state";
import { schema } from "../../model/schema.js";
import { editKeys } from "./edits.js";
import { breakLine, enter } from "./enter.js";
import { indent, outdent } from "./indent.js";
import { makePlain } from "./plain.js";

/** What the keys of the editor do. */
export const keys = (maxTreeDepth: number): Plugin[] => [
  keymap({
    Backspace: undoInputRule,
    "Mod-b": toggleMark(schema.marks.bold),
    "Mod-i": toggleMark(schema.marks.italic),
    "Mod-e": toggleMark(schema.marks.code),
    "Mod-z": undo,
    "Mod-y": redo,
    "Shift-Mod-z": redo,
  }),
  editKeys(
    new Map([
      ["Enter", enter],
      ["Shift-Enter", breakLine],
      ["Backspace", makePlain],
      ["Tab", indent(maxTreeDepth)],
      ["Shift-Tab", outdent],
    ]),
  ),
  keymap(baseKeymap),
];
