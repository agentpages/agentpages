import { baseKeymap, chainCommands } from "prosemirror-commands";
import { undoInputRule } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import { Plugin } from "prosemirror-state";
import { commandOf } from "./edits.js";
import { breakLine, enter } from "./enter.js";
import { indent, outdent } from "./indent.js";
import { flipToggle, tick } from "./kinds.js";
import { makePlain } from "./plain.js";
import { SHORTCUTS } from "./shortcuts.js";

const leaveEditor = (): Plugin =>
  new Plugin({
    props: {
      handleKeyDown: (view, { key }) => {
        if (key !== "Escape") return false;
        view.dom.blur();
        return true;
      },
    },
  });

/** What the keys of the editor do. */
export const keys = (): Plugin[] => [
  keymap({ ...SHORTCUTS, Backspace: undoInputRule }),
  keymap({
    Enter: commandOf(enter),
    "Shift-Enter": commandOf(breakLine),
    "Mod-Enter": chainCommands(commandOf(tick), commandOf(flipToggle)),
    Backspace: commandOf(makePlain),
    Tab: commandOf(indent),
    "Shift-Tab": commandOf(outdent),
  }),
  keymap(baseKeymap),
  leaveEditor(),
];
