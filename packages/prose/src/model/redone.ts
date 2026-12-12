import * as Y from "yjs";
import { idsOf, itemOf, keyOf, lettersOf, type Rewritten, sayAgain, yjsOf } from "./again.js";
import { othersOf, type LetterRead, takenOut } from "./copies.js";
import { AGAIN } from "./names.js";
import { rootsOf } from "./roots.js";
import { allWritten, AT_ONCE } from "./writing.js";

type Deletes = Y.Transaction["deleteSet"];

/** What Yjs's undo keeps of one change: what it deleted, and what it wrote. */
interface Undone {
  deletions: Deletes;
  insertions: Deletes;
}

/** The letters, atoms and markers that a change deleted and that Yjs's undo or redo wrote again. */
const rewrittenIn = (yjs: Y.Doc, deletions: Deletes): Y.ID[] => {
  const ids: Y.ID[][] = [];
  yjs.transact((transaction) => {
    Y.iterateDeletedStructs(transaction, deletions, (struct) => {
      if (struct instanceof Y.Item && struct.parentSub === null && struct.countable && struct.redone !== null) ids.push(idsOf(struct));
    });
  });
  return ids.flat();
};

/** The letters, atoms and markers of a text that some deletes took. */
const goneIn = (text: Y.Text, deletes: Deletes): LetterRead[] => {
  const gone: LetterRead[][] = [];
  yjsOf(text).transact((transaction) => {
    Y.iterateDeletedStructs(transaction, deletes, (struct) => {
      if (struct instanceof Y.Item && struct.parent === text && struct.deleted && struct.countable) gone.push(lettersOf(struct, 0));
    });
  });
  return gone.flat();
};

/** The letter that stands for one now: the last that Yjs's undo or redo wrote again for it. */
const standingNow = (yjs: Y.Doc, id: Y.ID): Y.ID => {
  const item = itemOf(yjs, id);
  if (item === null || item.redone === null) return id;
  return standingNow(yjs, Y.createID(item.redone.client, item.redone.clock + id.clock - item.id.clock));
};

/** The letters written again by an undo or redo, each with the copy that it took out of the text, or else the one it brings back. */
const replacedBy = (text: Y.Text, { deletions, insertions }: Undone): Rewritten[] => {
  const yjs = yjsOf(text);
  const rootOf = rootsOf(yjs);
  const taken = new Map(goneIn(text, insertions).map(({ id }) => [keyOf(rootOf(id)), id]));
  return rewrittenIn(yjs, deletions).map((was) => ({ now: standingNow(yjs, was), was: taken.get(keyOf(rootOf(was))) ?? was }));
};

/**
 * Says of the letters that Yjs's undo or redo wrote again which copies they replace, and takes every copy of those that
 * it took away as they were first typed, in a change of its own.
 */
export const sayRedone = (text: Y.Text, undone: Undone): void => {
  const yjs = yjsOf(text);
  const [copies, rootOf] = [replacedBy(text, undone), rootsOf(yjs)];
  const typed = goneIn(text, undone.insertions).filter(({ id }) => keyOf(rootOf(id)) === keyOf(id));
  const written = new Set(copies.map(({ now }) => keyOf(now)));
  yjs.transact(() => {
    allWritten(yjs, [sayAgain(yjs, copies), AT_ONCE]);
    allWritten(yjs, [takenOut(text, othersOf(text, { gone: typed, isNew: (id) => written.has(keyOf(id)) })), AT_ONCE]);
  }, AGAIN);
};
