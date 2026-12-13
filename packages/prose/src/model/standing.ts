import * as Y from "yjs";
import { idsOf, itemOf, keyOf, lettersOf, yjsOf } from "./again.js";
import { copiedIn, type LetterRead, samesOf } from "./copies.js";
import { byKey, joinedBy } from "./ranges.js";

type Deletes = Y.Transaction["deleteSet"];

/** What Yjs's undo keeps of one change: what it deleted, and what it wrote. */
export interface Undone {
  deletions: Deletes;
  insertions: Deletes;
}

/** The letters, atoms and markers of a text that some deletes took. */
export const goneIn = (text: Y.Text, deletes: Deletes): LetterRead[] => {
  const gone: LetterRead[][] = [];
  yjsOf(text).transact((transaction) => {
    Y.iterateDeletedStructs(transaction, deletes, (struct) => {
      if (struct instanceof Y.Item && struct.parent === text && struct.deleted && struct.countable) gone.push(lettersOf(struct, 0));
    });
  });
  return gone.flat();
};

/** The letter that stands for one now: the last that Yjs's undo or redo wrote again for it. */
export const standingNow = (yjs: Y.Doc, id: Y.ID): Y.ID => {
  const item = itemOf(yjs, id);
  if (item === null || item.redone === null) return id;
  return standingNow(yjs, Y.createID(item.redone.client, item.redone.clock + id.clock - item.id.clock));
};

/** The letters, atoms and markers of a text that some changes wrote, and that are still there. */
export const standingIn = (text: Y.Text, changes: readonly Undone[]): Y.ID[] => {
  const yjs = yjsOf(text);
  const written: Y.ID[][] = [];
  yjs.transact((transaction) => {
    for (const { insertions } of changes) {
      Y.iterateDeletedStructs(transaction, insertions, (struct) => {
        if (struct instanceof Y.Item && struct.parent === text && struct.countable) written.push(idsOf(struct));
      });
    }
  });
  return written.flat().map((id) => standingNow(yjs, id)).filter((id) => itemOf(yjs, id)?.deleted === false);
};

/** Some deletes without those of some letters. */
const without = ({ clients }: Deletes, letters: ReadonlySet<string>): Deletes => {
  const ids = [...clients].flatMap(([client, ranges]) => ranges.flatMap(({ clock, len }) => Array.from({ length: len }, (_each, at) => Y.createID(client, clock + at))));
  const rest = joinedBy(ids.filter((id) => !letters.has(keyOf(id))).map(({ client, clock }) => ({ client, from: clock, to: clock + 1 })));
  return Object.assign(Y.createDeleteSet(), { clients: new Map([...rest].map(([client, runs]) => [client, runs.map(({ from, to }) => ({ clock: from, len: to - from }))])) });
};

/**
 * What an undo or redo is to bring back of changes, each with those that are taken back with it: what they deleted, but
 * for the letters that stand only in copies that others wrote since. Those stay where the others put them. A change that
 * takes a copy of its own away always brings one back, for the Store may have left that one alone.
 */
export const broughtBack = (text: Y.Text, changes: readonly (readonly Undone[])[]): Deletes[] => {
  const sameOf = samesOf(yjsOf(text));
  const copies = byKey(copiedIn(text), sameOf);
  return changes.flatMap((together) => {
    const gone = copies.size === 0 ? [] : together.flatMap(({ deletions }) => goneIn(text, deletions)).filter((letter) => copies.has(sameOf(letter)));
    if (gone.length === 0) return together.map(({ deletions }) => deletions);
    const own = new Set(standingIn(text, together).map(keyOf));
    const stands = gone.filter((letter) => copies.get(sameOf(letter))?.every(({ id }) => !own.has(keyOf(id))));
    const letters = new Set(stands.map(({ id }) => keyOf(id)));
    return together.map(({ deletions }) => without(deletions, letters));
  });
};
