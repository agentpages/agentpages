import * as Y from "yjs";
import { type Rewritten, yjsOf, idsOf, itemOf, onlyMissing, sayAgain } from "./again.js";
import { AGAIN } from "./names.js";

/** What Yjs's undo keeps of one change: what it deleted. */
interface Undone {
  deletions: Parameters<typeof Y.iterateDeletedStructs>[1];
}

/** The letters, atoms and markers that a change deleted and that Yjs's undo or redo wrote again. */
const rewrittenIn = (yjs: Y.Doc, { deletions }: Undone): Y.ID[] => {
  const ids: Y.ID[][] = [];
  yjs.transact((transaction) => {
    Y.iterateDeletedStructs(transaction, deletions, (struct) => {
      if (struct instanceof Y.Item && struct.parentSub === null && struct.countable && struct.redone !== null) ids.push(idsOf(struct));
    });
  });
  return ids.flat();
};

/** The letter that stands for one now: the last that Yjs's undo or redo wrote again for it. */
const standingNow = (yjs: Y.Doc, id: Y.ID): Y.ID => {
  const item = itemOf(yjs, id);
  if (item === null || item.redone === null) return id;
  return standingNow(yjs, Y.createID(item.redone.client, item.redone.clock + id.clock - item.id.clock));
};

/**
 * Says of the letters that Yjs's undo or redo wrote again which letters they are, in a change of their own, and leaves
 * only those that the text had no more: what others put somewhere else meanwhile stays there.
 */
export const sayRedone = (text: Y.Text, undone: Undone): void => {
  const yjs = yjsOf(text);
  const copies = rewrittenIn(yjs, undone).map((was): Rewritten => ({ now: standingNow(yjs, was), was }));
  yjs.transact(() => {
    sayAgain(yjs, copies);
    onlyMissing(text, copies.map(({ now }) => now));
  }, AGAIN);
};
