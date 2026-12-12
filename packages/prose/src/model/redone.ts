import * as Y from "yjs";
import { AGAIN, type Again, docOf, itemOf, keyOf, rootOf, tagAt } from "./again.js";

type Deletions = Parameters<typeof Y.iterateDeletedStructs>[1];

/** What Yjs's undo keeps of one change: what it deleted, and what else it was told. */
interface Undone {
  deletions: Deletions;
  meta: Map<unknown, unknown>;
}

/** The letter that each letter a change deleted is, by the key of its id. */
class Roots extends Map<string, Y.ID> {}

const rootsOf = ({ meta }: Undone): Roots => {
  const kept = meta.get(AGAIN);
  if (kept instanceof Roots) return kept;
  const roots = new Roots();
  meta.set(AGAIN, roots);
  return roots;
};

/** The `again` an item says from there on, if it is there or the change deleted it with the letters. */
const saidBy = ({ content, deleted, id }: Y.Item, deletions: Deletions): Y.ContentFormat | null =>
  content instanceof Y.ContentFormat && content.key === AGAIN && (!deleted || Y.isDeleted(deletions, id)) ? content : null;

/** The `again` that a letter had before a change deleted it. */
const againOf = (item: Y.Item, deletions: Deletions): unknown => {
  for (let left = item.left; left !== null; left = left.left) {
    const said = saidBy(left, deletions);
    if (said !== null) return said.value;
  }
  return null;
};

/** The letters that a change deleted. */
const deletedIn = (text: Y.Text, deletions: Deletions): Y.Item[] => {
  const items: Y.Item[] = [];
  docOf(text).transact((transaction) => {
    Y.iterateDeletedStructs(transaction, deletions, (struct) => {
      if (struct instanceof Y.Item && struct.content instanceof Y.ContentString) items.push(struct);
    });
  });
  return items;
};

const idsOf = ({ id, length }: Y.Item): Y.ID[] => Array.from({ length }, (_, offset) => Y.createID(id.client, id.clock + offset));

/**
 * Keeps which letters the letters an undo may write again are. Yjs drops the attributes of letters soon after they are
 * deleted, so this is read when the change is kept.
 */
export const keepRoots = (text: Y.Text, undone: Undone): void => {
  const roots = rootsOf(undone);
  for (const item of deletedIn(text, undone.deletions)) {
    const again = againOf(item, undone.deletions);
    idsOf(item).forEach((id, offset) => {
      if (!roots.has(keyOf(id))) roots.set(keyOf(id), rootOf({ item, offset, again }));
    });
  }
};

/** The letter that stands for one now: the last that Yjs's undo or redo wrote again for it. */
const standingNow = (text: Y.Text, id: Y.ID): Y.ID => {
  const item = itemOf(text, id);
  if (item === null || item.redone === null) return id;
  return standingNow(text, Y.createID(item.redone.client, item.redone.clock + id.clock - item.id.clock));
};

/** Where a letter is in its text, while it is there. */
const placeOf = (text: Y.Text, id: Y.ID): number | null => {
  if (itemOf(text, id)?.deleted !== false) return null;
  return Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON({ item: id }), docOf(text))?.index ?? null;
};

/** The letters that an undo or a redo wrote again, and the letters they are. */
const redoneIn = (text: Y.Text, undone: Undone): Again[] => {
  const roots = rootsOf(undone);
  return deletedIn(text, undone.deletions)
    .filter(({ redone }) => redone !== null)
    .flatMap(idsOf)
    .flatMap((was): Again[] => {
      const now = standingNow(text, was);
      const at = placeOf(text, now);
      return at === null ? [] : [{ at, now, root: roots.get(keyOf(was)) ?? was }];
    })
    .toSorted((one, other) => one.at - other.at);
};

/** Says of the letters that Yjs's undo or redo wrote again which letters they are, in a change of their own. */
export const tagRedone = (text: Y.Text, undone: Undone): void => {
  docOf(text).transact(() => {
    tagAt(text, redoneIn(text, undone));
  }, AGAIN);
};
