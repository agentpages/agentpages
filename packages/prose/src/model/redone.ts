import * as Y from "yjs";
import { type Rewritten, docOf, idsOf, sayAgain } from "./again.js";
import { AGAIN } from "./names.js";

/** What Yjs's undo keeps of one change: what it deleted. */
interface Undone {
  deletions: Parameters<typeof Y.iterateDeletedStructs>[1];
}

/** The letters that a change deleted and that Yjs's undo or redo may have written again. */
const rewrittenIn = (yjs: Y.Doc, { deletions }: Undone): Y.ID[] => {
  const ids: Y.ID[][] = [];
  yjs.transact((transaction) => {
    Y.iterateDeletedStructs(transaction, deletions, (struct) => {
      if (struct instanceof Y.Item && struct.content instanceof Y.ContentString) ids.push(idsOf(struct));
    });
  });
  return ids.flat();
};

/** The letter that stands for one now: the last that Yjs's undo or redo wrote again for it. */
const standingNow = (yjs: Y.Doc, id: Y.ID): Y.ID => {
  const { id: first, redone } = Y.getItem(yjs.store, id);
  return redone === null ? id : standingNow(yjs, Y.createID(redone.client, redone.clock + id.clock - first.clock));
};

/** Says of the letters that Yjs's undo or redo wrote again which letters they are, in a change of their own. */
export const sayRedone = (text: Y.Text, undone: Undone): void => {
  const yjs = docOf(text);
  const copies = rewrittenIn(yjs, undone).map((was): Rewritten => ({ now: standingNow(yjs, was), was }));
  yjs.transact(() => {
    sayAgain(yjs, copies);
  }, AGAIN);
};
