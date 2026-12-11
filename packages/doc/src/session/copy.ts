import { FRAGMENT } from "@agentpages/prose";
import * as Y from "yjs";
import { rescue } from "./rescue.js";

/** The origin of every change that came from the Store. */
export const STORE: unique symbol = Symbol("store");

/** The person's copy of a document, and what of it the Store does not have. */
export interface BodyCopy {
  body: Y.XmlFragment;
  unsent: Uint8Array[];
}

const holding = (updates: readonly Uint8Array[]): Y.Doc => {
  const doc = new Y.Doc();
  updates.forEach((update) => {
    Y.applyUpdate(doc, update, STORE);
  });
  return doc;
};

const isWhole = ({ store }: Y.Doc): boolean => store.pendingStructs === null && store.pendingDs === null;

const rescued = (body: Y.XmlFragment, from: BodyCopy): Uint8Array[] => {
  const before = Y.encodeStateVector(body.doc ?? new Y.Doc());
  const { doc } = body;
  if (doc === null) return [];
  doc.transact(() => {
    rescue(body, { from: from.body, updates: from.unsent });
  });
  return body.length === 0 ? [] : [Y.encodeStateAsUpdate(doc, before)];
};

/**
 * A new copy of the document as the Store has it, with what the Store does not have of the last copy. Where that was
 * made in a document the Store no longer has, its blocks are put back as new ones.
 */
export const copyOf = (state: Uint8Array | null, last: BodyCopy | undefined): BodyCopy => {
  const stored = state === null ? [] : [state];
  const merged = holding([...stored, ...(last?.unsent ?? [])]);
  if (last === undefined || isWhole(merged)) return { body: merged.getXmlFragment(FRAGMENT), unsent: last?.unsent ?? [] };
  const body = holding(stored).getXmlFragment(FRAGMENT);
  return { body, unsent: rescued(body, last) };
};
