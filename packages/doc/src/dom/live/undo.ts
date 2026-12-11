import { ySyncPluginKey, yUndoPlugin } from "@tiptap/y-tiptap";
import type { Plugin } from "prosemirror-state";
import * as Y from "yjs";

const isLast = (body: Y.XmlFragment, type: unknown): boolean => body.length === 1 && type instanceof Y.XmlElement && type.nodeName === "textblock" && type.parent === body;

/** Whether a block holds what others wrote in it, or is the only one, so that undoing its making leaves it there. */
const staysIn = (body: Y.XmlFragment, type: unknown): boolean => {
  const holds = (type instanceof Y.XmlElement || type instanceof Y.XmlText) && type.length > 0;
  return holds || isLast(body, type) || (type instanceof Y.XmlText && isLast(body, type.parent));
};

/** Undo and redo of what the person did, and of nothing that others did. */
export const undoing = (body: Y.XmlFragment): Plugin => {
  const undoManager = new Y.UndoManager(body, {
    trackedOrigins: new Set([ySyncPluginKey]),
    deleteFilter: ({ content }) => !(content instanceof Y.ContentType && staysIn(body, content.type)),
    captureTransaction: ({ meta }) => meta.get("addToHistory") !== false,
  });
  return yUndoPlugin({ undoManager });
};
