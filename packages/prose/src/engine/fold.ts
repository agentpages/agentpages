import type { LiveChange } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { blocksIn, Unreadable } from "../model/flat.js";
import { TEXT } from "../model/names.js";
import { schema } from "../model/schema.js";

export const textOf = (yjs: Y.Doc): Y.Text => yjs.getText(TEXT);

/** Whether a Yjs document holds every update that what it was given builds on. */
export const isComplete = ({ store }: Y.Doc): boolean => store.pendingStructs === null && store.pendingDs === null;

/** A live document as Yjs holds it. */
export const folded = (parts: readonly Uint8Array[]): Y.Doc => {
  const yjs = new Y.Doc();
  yjs.transact(() => {
    for (const part of parts) Y.applyUpdate(yjs, part);
  });
  return yjs;
};

/** Refuses a Yjs document with a root other than the text. */
export const checkRoots = (yjs: Y.Doc): void => {
  const stray = [...yjs.share.keys()].find((root) => root !== TEXT);
  if (stray !== undefined) throw new Unreadable(`A document has no root ${stray}.`);
};

/**
 * The document that Yjs holds. It changes nothing: what cannot be read is an error, and never removed. A merge of two
 * documents can always be read, for every block is valid beside any other.
 */
export const documentIn = (yjs: Y.Doc): Node => {
  checkRoots(yjs);
  return schema.node("doc", null, blocksIn(textOf(yjs)));
};

/** What is done to a live document from now on, until it is asked for. */
export const recorded = (yjs: Y.Doc): ((notices: string[]) => LiveChange | null) => {
  const updates: Uint8Array[] = [];
  const record = (update: Uint8Array): void => {
    updates.push(update);
  };
  yjs.on("update", record);
  return (notices) => {
    yjs.off("update", record);
    return updates.length === 0 ? null : { update: Y.mergeUpdates(updates), notices };
  };
};
