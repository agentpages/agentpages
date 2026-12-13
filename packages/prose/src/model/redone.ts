import * as Y from "yjs";
import { entriesIn, keyOf, type Rewritten, sayAgain, yjsOf } from "./again.js";
import { runOfOld } from "./copies.js";
import { AGAIN } from "./names.js";
import { byKey, idsIn, isWithin, runOf, runOfItem } from "./ranges.js";
import { rootsOf } from "./roots.js";
import { goneIn, standingIn, standingNow, type Undone } from "./standing.js";
import { allWritten } from "./writing.js";

/** The letters, atoms and markers that a change deleted and that Yjs's undo or redo wrote again, and what stands for them. */
const rewrittenIn = (yjs: Y.Doc, deletions: Undone["deletions"]): Rewritten[] => {
  const ids: Y.ID[][] = [];
  yjs.transact((transaction) => {
    Y.iterateDeletedStructs(transaction, deletions, (struct) => {
      if (struct instanceof Y.Item && struct.parentSub === null && struct.countable && struct.redone !== null) ids.push(idsIn(runOfItem(struct)));
    });
  });
  const nowOf = standingNow(yjs);
  return ids.flat().map((was) => ({ now: nowOf(was), was }));
};

/** An undo or redo of one change, and how to say what it did. */
export interface Redone {
  undone: Undone;
  /** The changes that the same undo or redo takes back after this one. */
  rest: readonly Undone[];
  /** The most bytes that one change is to take. */
  most: number;
}

/** Takes the first copy that a letter may be in place of. As long as there are others, no other letter gets it. */
const takenFrom = (copies: Y.ID[], mayBe: (id: Y.ID) => boolean): Y.ID | undefined => {
  const at = copies.findIndex(mayBe);
  return copies.length > 1 && at !== -1 ? copies.splice(at, 1)[0] : copies[at];
};

/**
 * The letters written again by an undo or redo, each with a copy that it takes out of the text next, or that it took
 * out, or else the one it brings back. So the Store keeps what is written again before the copy goes. Nothing says yet
 * what those written again are: the same as what they bring back. One that goes next is in place of no other of them.
 */
const replacedBy = (text: Y.Text, { undone, rest }: Redone): Rewritten[] => {
  const yjs = yjsOf(text);
  const [rootOf, rewritten] = [rootsOf(yjs), rewrittenIn(yjs, undone.deletions)];
  const broughtBy = new Map(rewritten.map(({ now, was }) => [now.clock, was]));
  const broughtFor = (id: Y.ID): Y.ID | undefined => (id.client === yjs.clientID ? broughtBy.get(id.clock) : undefined);
  const firstOf = (id: Y.ID): Y.ID => rootOf(broughtFor(id) ?? id);
  const [isAsked, isReplaced] = [isWithin(rewritten.map(({ was }) => runOf(rootOf(was)))), isWithin(entriesIn(yjs).map(runOfOld))];
  const next = standingIn(text, rest);
  const standing = next.flatMap(idsIn);
  const copies = [...standing.filter((id) => !isReplaced(id)), ...standing.filter(isReplaced), ...goneIn(text, undone.insertions).flatMap(idsIn)];
  const left = byKey(copies.filter((id) => isAsked(firstOf(id))), (id) => keyOf(firstOf(id)));
  const goesNext = isWithin(next);
  return rewritten.map(({ now, was }) => {
    const isLast = !goesNext(now);
    return { now, was: takenFrom(left.get(keyOf(rootOf(was))) ?? [], (id) => isLast || broughtFor(id) === undefined) ?? was };
  });
};

/** Says of the letters that Yjs's undo or redo wrote again which copies they replace, in changes of their own. */
export const sayRedone = (text: Y.Text, redone: Redone): void => {
  const yjs = yjsOf(text);
  allWritten(yjs, [sayAgain(yjs, replacedBy(text, redone)), { origin: AGAIN, most: redone.most }]);
};
