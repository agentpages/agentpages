import type { Commit, StateListResult } from "@agentpages/protocol";

/** What a view knows of the documents it follows: the last commit it applied and the revision of each document. */
export interface Copy {
  collections: string[];
  applied: number;
  revisions: ReadonlyMap<string, number>;
}

/** What a commit offered to a copy is: the next one, with the copy it makes, one past a gap, or one already applied (STATE-22). */
export interface Offered {
  gap: boolean;
  next?: { copy: Copy; commit: Commit };
}

const keyOf = ({ collection, id }: { collection: string; id: string }): string => `${collection}/${id}`;

export const emptyCopy = (collections: string[]): Copy => ({ collections, applied: 0, revisions: new Map() });

/** The copy that lists of every followed collection give. It starts at the smallest `seq` any of them returned (REL-14). */
export const listedCopy = ({ collections }: Copy, lists: StateListResult[]): Copy => ({
  collections,
  applied: Math.min(...lists.map((list) => list.seq)),
  revisions: new Map(lists.flatMap((list) => list.documents).map((document) => [keyOf(document), document.revision])),
});

/** The commit as the follower gets it: only followed collections, and only revisions the copy has not seen. */
const unseen = (copy: Copy, commit: Commit): Commit => ({
  ...commit,
  changes: commit.changes.filter(
    (change) =>
      copy.collections.includes(change.collection) && change.revision > (copy.revisions.get(keyOf(change)) ?? 0),
  ),
});

const applied = (copy: Copy, commit: Commit): Copy => ({
  collections: copy.collections,
  applied: commit.seq,
  revisions: new Map([...copy.revisions, ...commit.changes.map((change): [string, number] => [keyOf(change), change.revision])]),
});

export const offer = (copy: Copy, commit: Commit): Offered => {
  if (commit.seq !== copy.applied + 1) return { gap: commit.seq > copy.applied };
  const next = unseen(copy, commit);
  return { gap: false, next: { commit: next, copy: applied(copy, next) } };
};
