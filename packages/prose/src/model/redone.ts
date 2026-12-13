import * as Y from "yjs";
import { entriesIn, idsOf, keyOf, type Rewritten, sayAgain, yjsOf } from "./again.js";
import { othersOf, runOfOld, takenOut } from "./copies.js";
import { AGAIN } from "./names.js";
import { byKey, isWithin } from "./ranges.js";
import { rootsOf } from "./roots.js";
import { goneIn, standingIn, standingNow, type Undone } from "./standing.js";
import { allWritten, type YjsWrite } from "./writing.js";

/** The letters, atoms and markers that a change deleted and that Yjs's undo or redo wrote again. */
const rewrittenIn = (yjs: Y.Doc, deletions: Undone["deletions"]): Y.ID[] => {
  const ids: Y.ID[][] = [];
  yjs.transact((transaction) => {
    Y.iterateDeletedStructs(transaction, deletions, (struct) => {
      if (struct instanceof Y.Item && struct.parentSub === null && struct.countable && struct.redone !== null) ids.push(idsOf(struct));
    });
  });
  return ids.flat();
};

/** An undo or redo of one change, and how to say what it did. */
export interface Redone {
  undone: Undone;
  /** The changes that the same undo or redo takes back after this one. */
  rest: readonly Undone[];
  /** The changes that it took back before this one. */
  done: readonly Undone[];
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
  const rootOf = rootsOf(yjs);
  const rewritten = rewrittenIn(yjs, undone.deletions).map((was): Rewritten => ({ now: standingNow(yjs, was), was }));
  const broughtBy = new Map(rewritten.map(({ now, was }) => [keyOf(now), was]));
  const firstOf = (id: Y.ID): string => keyOf(rootOf(broughtBy.get(keyOf(id)) ?? id));
  const isReplaced = isWithin(entriesIn(yjs).map(runOfOld));
  const standing = standingIn(text, rest);
  const copies = [...standing.filter((id) => !isReplaced(id)), ...standing.filter(isReplaced), ...goneIn(text, undone.insertions).map(({ id }) => id)];
  const left = byKey(copies, firstOf);
  const goesNext = new Set(standing.map(keyOf));
  return rewritten.map(({ now, was }) => {
    const isLast = !goesNext.has(keyOf(now));
    return { now, was: takenFrom(left.get(firstOf(was)) ?? [], (id) => isLast || !broughtBy.has(keyOf(id))) ?? was };
  });
};

/**
 * Says of the letters that Yjs's undo or redo wrote again which copies they replace, and takes every copy of those that
 * it took away as they were typed, or as it brought those back before, in changes of their own.
 */
export const sayRedone = (text: Y.Text, redone: Redone): void => {
  const yjs = yjsOf(text);
  const { undone, done, most } = redone;
  const [copies, rootOf] = [replacedBy(text, redone), rootsOf(yjs)];
  const typed = goneIn(text, undone.insertions).filter(({ id }) => keyOf(standingNow(yjs, rootOf(id))) === keyOf(standingNow(yjs, id)));
  const written = new Set([undone, ...done].flatMap(({ deletions }) => rewrittenIn(yjs, deletions)).map((id) => keyOf(standingNow(yjs, id))));
  const writes = function* (): Generator<YjsWrite> {
    yield* sayAgain(yjs, copies);
    yield* takenOut(text, othersOf(text, { gone: typed, isNew: (id) => written.has(keyOf(id)) }));
  };
  allWritten(yjs, [writes(), { origin: AGAIN, most }]);
};
