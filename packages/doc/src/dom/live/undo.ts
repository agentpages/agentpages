import { type Command, Plugin, PluginKey } from "prosemirror-state";
import { yjsOf, sayRedone, spansOf } from "@agentpages/prose";
import * as Y from "yjs";
import { BINDING } from "./binding.js";

const UNDO = new PluginKey<Y.UndoManager>("undo");

/** Undo and redo of what the person did, and of nothing that others did. */
export const undoing = (text: Y.Text): Plugin<Y.UndoManager> => {
  const manager = new Y.UndoManager([text, spansOf(yjsOf(text))], {
    trackedOrigins: new Set([BINDING]),
    captureTransaction: ({ meta }) => meta.get("addToHistory") !== false,
  });
  manager.on("stack-item-popped", ({ stackItem }) => {
    sayRedone(text, stackItem);
  });
  return new Plugin({ key: UNDO, state: { init: () => manager, apply: (_, kept) => kept }, view: () => ({ destroy: () => { manager.destroy(); } }) });
};

/** Undoes the last thing the person did. */
export const undo: Command = (state) => (UNDO.getState(state)?.undo() ?? null) !== null;

/** Does again what the person undid last. */
export const redo: Command = (state) => (UNDO.getState(state)?.redo() ?? null) !== null;
