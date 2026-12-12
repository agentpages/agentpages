import type { Commit, StateListResult } from "@agentpages/protocol";

/** What a view knows of the documents it follows: the last commit it applied and the revision of each document. */
export interface Copy {
  collections: string[];
  applied: number;
  revisions: Map<string, number>;
}

/** What a commit offered to a copy is: the next one, as the follower gets it, one past a gap, or one already applied (STATE-22). */
export interface Offered {
  gap: boolean;
  next?: Commit;
}

const keyOf = ({ collection, id }: { collection: string; id: string }): string => `${collection}/${id}`;

export const emptyCopy = (collections: string[]): Copy => ({ collections, applied: 0, revisions: new Map() });

/** Replaces the copy with lists of every followed collection. It starts at the smallest `seq` any of them returned (REL-14). */
export const relist = (copy: Copy, lists: StateListResult[]): void => {
  copy.applied = Math.min(...lists.map((list) => list.seq));
  copy.revisions = new Map(lists.flatMap((list) => list.documents).map((document) => [keyOf(document), document.revision]));
};

/** The commit as the follower gets it: only followed collections, and only revisions the copy has not seen. */
const unseen = (copy: Copy, commit: Commit): Commit => ({
  ...commit,
  changes: commit.changes.filter(
    (change) =>
      copy.collections.includes(change.collection) && change.revision > (copy.revisions.get(keyOf(change)) ?? 0),
  ),
});

/** Takes a commit into the copy when it is the next one. */
export const offer = (copy: Copy, commit: Commit): Offered => {
  if (commit.seq !== copy.applied + 1) return { gap: commit.seq > copy.applied };
  const next = unseen(copy, commit);
  copy.applied = commit.seq;
  if (next.changes.length > 0) next.changes.forEach((change) => {
    copy.revisions.set(keyOf(change), change.revision);
  });
  return { gap: false, next };
};
