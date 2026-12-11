import type { Commit } from "@agentpages/protocol";
import type { Key, Tx } from "@agentpages/storage";
import type { Pending } from "../state/records.js";
import { bytesKey, editionKey } from "./keys.js";

/** Writes the revision of a live document that an op made, and keeps every one before it. */
export const saveEdition =
  (tx: Tx, { scope, commit: { at, by } }: { scope: Key; commit: Commit }) =>
  ({ op: named, revision: before, edition }: Pending): void => {
    if (edition === undefined) return;
    const edited = { named, revision: before + 1 };
    const made = { revision: edited.revision, at, by, deleted: edition.deleted };
    if (edition.deleted) {
      tx.put(editionKey(scope, edited), made);
      return;
    }
    tx.put(editionKey(scope, edited), { ...made, ...edition.held });
    tx.put(bytesKey(scope, edited), edition.bytes);
  };
