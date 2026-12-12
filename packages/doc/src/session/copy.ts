import * as Y from "yjs";

/** The origin of every change that came from the Store. */
export const STORE: unique symbol = Symbol("store");

/** Brings updates into a document. A document that nobody wrote yet has none. */
const brought = (doc: Y.Doc, updates: readonly (Uint8Array | null)[]): Y.Doc => {
  for (const update of updates) if (update !== null) Y.applyUpdate(doc, update, STORE);
  return doc;
};

const holds = (doc: Y.Doc, other: Y.Doc): boolean =>
  [...Y.decodeStateVector(Y.encodeStateVector(other))].every(([client, clock]) => Y.getState(doc.store, client) >= clock);

/** What a person has once the document was read: what they had, the document as the Store has it, and what the Store does not have of them. */
export interface Resync {
  had: Y.Doc | null;
  stored: Uint8Array | null;
  unsent: readonly Uint8Array[];
}

/** The person's copy brought up to the Store's, or a new one when theirs holds what the Store has no longer, as after a delete. */
export const readInto = ({ had, stored, unsent }: Resync): Y.Doc => {
  const made = brought(new Y.Doc({ gc: false }), [stored, ...unsent]);
  return had !== null && holds(made, had) ? brought(had, [stored]) : made;
};
