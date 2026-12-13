import type { LiveChange } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { againOf } from "../model/again.js";
import { blocksIn } from "../model/flat.js";
import { TEXT } from "../model/names.js";
import { schema } from "../model/schema.js";

export const textOf = (yjs: Y.Doc): Y.Text => yjs.getText(TEXT);

/** Whether a Yjs document holds every update that what it was given builds on. */
export const isComplete = ({ store }: Y.Doc): boolean => store.pendingStructs === null && store.pendingDs === null;

/** A live document that nobody wrote in yet. What says which letters are written again is opened first: Yjs would not know later whose the removed entries were. */
export const unwritten = (): Y.Doc => {
  const yjs = new Y.Doc();
  againOf(yjs);
  return yjs;
};

/** A live document as Yjs holds it. */
export const folded = (parts: readonly Uint8Array[]): Y.Doc => {
  const yjs = unwritten();
  yjs.transact(() => {
    for (const part of parts) Y.applyUpdate(yjs, part);
  });
  return yjs;
};

/**
 * The document that Yjs holds. It changes nothing: what cannot be read is an error, and never removed. A merge of two
 * documents can always be read, for every block is valid beside any other.
 */
export const documentIn = (yjs: Y.Doc): Node => schema.node("doc", null, blocksIn(textOf(yjs)));

/** What is done to a live document from now on, until it is asked for. It has no notices where nothing was repaired. */
export const recorded = (yjs: Y.Doc): ((notices?: string[]) => LiveChange | null) => {
  const updates: Uint8Array[] = [];
  const record = (update: Uint8Array): void => {
    updates.push(update);
  };
  yjs.on("update", record);
  return (notices = []) => {
    yjs.off("update", record);
    return updates.length === 0 ? null : { update: Y.mergeUpdates(updates), notices };
  };
};
