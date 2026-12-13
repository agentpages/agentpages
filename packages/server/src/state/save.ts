import type { Change, Commit } from "@agentpages/protocol";
import type { Key, Tx } from "@agentpages/storage";
import { saveEdition } from "../live/save.js";
import { metaKey } from "../pages/keys.js";
import { keep, writtenIn } from "../pipeline/index.js";
import type { Before } from "./records.js";
import { documentKey, headKey, logKey, revisionKey } from "./keys.js";

const saveChange =
  (tx: Tx, scope: Key) =>
  (change: Change): void => {
    tx.put(revisionKey(scope, change), { revision: change.revision });
    if (change.document === null) tx.delete(documentKey(scope, change));
    else tx.put(documentKey(scope, change), { ...change.document });
  };

export interface CommitToSave {
  scope: Key;
  /** The ops it is of. */
  pending: Before["pending"];
  commit: Commit;
  /** The page of the scope. */
  pageId: string;
}

/** Notes when the commit before this one was written. The last commit of a scope has no note, so no sweep deletes it. */
const keepBefore = async (tx: Tx, { scope, commit, pageId }: CommitToSave): Promise<void> => {
  const row = logKey(scope, commit.seq - 1);
  const before = await tx.get(row);
  if (before !== undefined) keep(tx, { kind: "commit", at: writtenIn(before), row, lock: metaKey(pageId) });
};

/**
 * Writes a commit: every counter and document it changes, the revisions of its live documents, its place in the log, a
 * note of when the one before it was written, and the new head.
 */
export const saveCommit = async (tx: Tx, saving: CommitToSave): Promise<void> => {
  const { scope, pending, commit } = saving;
  await keepBefore(tx, saving);
  commit.changes.forEach(saveChange(tx, scope));
  pending.forEach(saveEdition(tx, { scope, commit }));
  tx.put(logKey(scope, commit.seq), { ...commit });
  tx.put(headKey(scope), { seq: commit.seq });
};
