import { FRAGMENT } from "@agentpages/prose";
import * as Y from "yjs";

/** The origin of every change that came from the Store. */
export const STORE: unique symbol = Symbol("store");

/** The person's copy of a document, and what of it the Store does not have. */
export interface BodyCopy {
  body: Y.XmlFragment;
  unsent: Uint8Array[];
}

/** A new copy of the document as the Store has it, with what the Store does not have of the last copy. */
export const copyOf = (state: Uint8Array | null, unsent: Uint8Array[]): BodyCopy => {
  const doc = new Y.Doc();
  for (const update of [...(state === null ? [] : [state]), ...unsent]) Y.applyUpdate(doc, update, STORE);
  return { body: doc.getXmlFragment(FRAGMENT), unsent };
};
