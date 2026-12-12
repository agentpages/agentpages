import type { Key } from "@agentpages/storage";
import { counted, segment } from "../pipeline/index.js";
import type { DocumentId } from "../state/keys.js";

/** One revision of a live document. */
export interface Edited {
  named: DocumentId;
  revision: number;
}

/** Every revision of a live document, oldest first. */
export const editionsPrefix = (scope: Key, { collection, id }: DocumentId): Key => `${scope}h/${collection}/${id}/`;

/** One revision: who made it and when, and how its document is kept. */
export const editionKey = (scope: Key, { named, revision }: Edited): Key => `${editionsPrefix(scope, named)}${counted(revision)}`;

/** Who writes to a live document under a name. */
export const writerKey = (scope: Key, { named: { collection, id }, writer }: { named: DocumentId; writer: string }): Key => `${scope}w/${collection}/${id}/${segment(writer)}`;

const bytesPrefix = (scope: Key, { collection, id }: DocumentId): Key => `${scope}b/${collection}/${id}/`;

/** What a revision saved: a checkpoint, or the update it brought. */
export const bytesKey = (scope: Key, { named, revision }: Edited): Key => `${bytesPrefix(scope, named)}${counted(revision)}`;

/** What every revision from `revision` on saved, oldest first. */
export const bytesFrom = (scope: Key, { named, revision }: Edited): { prefix: Key; after: Key } => ({
  prefix: bytesPrefix(scope, named),
  after: bytesKey(scope, { named, revision: revision - 1 }),
});
