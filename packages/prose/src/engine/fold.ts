import type { LiveChange, LiveDocument } from "@agentpages/protocol";
import type { Attrs, Node } from "prosemirror-model";
import * as Y from "yjs";
import { againOf } from "../model/again.js";
import { blocksIn } from "../model/nested.js";
import { LOOK, TEXT } from "../model/names.js";
import { schema } from "../model/schema.js";
import { spansOf } from "../model/spans.js";
import { Unreadable } from "../model/unreadable.js";
import { clientOf, randomFrom } from "./digest.js";

export const textOf = (yjs: Y.Doc): Y.Text => yjs.getText(TEXT);

/** How the document looks: the attributes of its root. */
export const lookOf = (yjs: Y.Doc): Y.Map<unknown> => yjs.getMap(LOOK);

const lookIn = (yjs: Y.Doc): Attrs => {
  const look = lookOf(yjs).toJSON();
  const stray = Object.keys(look).find((key) => !Object.hasOwn(schema.topNodeType.spec.attrs ?? {}, key));
  if (stray !== undefined) throw new Unreadable(`A document has no look ${stray}.`);
  return look;
};

/** Checks the look of a document alone, which is all an update to it can leave unreadable. */
export const checkLook = (yjs: Y.Doc): void => {
  schema.node("doc", lookIn(yjs)).check();
};

/** Whether a Yjs document holds every update that what it was given builds on. */
export const isComplete = ({ store }: Y.Doc): boolean => store.pendingStructs === null && store.pendingDs === null;

/** A live document that nobody wrote in yet. Its roots are opened first: until then Yjs does not know what they are. */
export const unwritten = (): Y.Doc => {
  const yjs = new Y.Doc();
  againOf(yjs);
  spansOf(yjs);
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
export const documentIn = (yjs: Y.Doc): Node => schema.node("doc", lookIn(yjs), blocksIn(textOf(yjs)));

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

/** Writes into a live document in the name of the Store. */
export const writing = <T>(yjs: Y.Doc, [{ session }, write]: [LiveDocument, () => T]): T => {
  yjs.clientID = clientOf(session);
  return yjs.transact(write);
};

/** Ids for new blocks, the same whenever the same document is changed. */
export const randomIn = (yjs: Y.Doc, { session }: LiveDocument): (() => number) => randomFrom(`${session}/${String(Y.encodeStateVector(yjs))}`);
