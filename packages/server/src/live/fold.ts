import type { LiveDocument } from "@agentpages/protocol";
import type { Key, Reader } from "@agentpages/storage";
import { bytesOf } from "../pipeline/index.js";
import type { Held } from "./edition.js";
import { bytesFrom, type Edited } from "./keys.js";

/** The most rows a fold reads: a checkpoint, and the updates after it. */
export const FOLDED = 256;

export interface Folding extends Edited {
  scope: Key;
  held: Held;
}

/** A live document as one of its revisions left it, folded from the last checkpoint before that revision. */
export const folded = async (tx: Reader, { scope, named, revision, held: { session, from } }: Folding): Promise<LiveDocument> => {
  const rows = await tx.scan({ ...bytesFrom(scope, { named, revision: from }), limit: revision - from + 1 });
  return { session, parts: rows.map(([, stored]) => bytesOf(stored)) };
};
