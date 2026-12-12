import { sayRedone, spansOf, yjsOf } from "@agentpages/prose";
import { keymap } from "prosemirror-keymap";
import type { Command, Plugin } from "prosemirror-state";
import * as Y from "yjs";
import { BINDING } from "./binding.js";

/** The keys that undo and redo what the person did, and nothing that others did. */
export const undoing = (text: Y.Text): Plugin => {
  const manager = new Y.UndoManager([text, spansOf(yjsOf(text))], { trackedOrigins: new Set([BINDING]) });
  manager.on("stack-item-popped", ({ stackItem }) => {
    sayRedone(text, stackItem);
  });
  const doing =
    (act: "undo" | "redo"): Command =>
    () => {
      manager[act]();
      return true;
    };
  return keymap({ "Mod-z": doing("undo"), "Mod-y": doing("redo"), "Shift-Mod-z": doing("redo") });
};
