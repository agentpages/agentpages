import * as Y from "yjs";
import { lettersOf, yjsOf } from "./again.js";
import { type Copies, copiesOf, type LetterRead } from "./copies.js";
import { type IdRun, idsIn, isWithin, joinedBy, type Lead, leadingTo, runOf, runOfItem } from "./ranges.js";

type Deletes = Y.Transaction["deleteSet"];

/** What Yjs's undo keeps of one change: what it deleted, and what it wrote. */
export interface Undone {
  deletions: Deletes;
  insertions: Deletes;
}

/** The items of a text that hold letters, atoms or markers, among those that a change names. */
const itemsIn = (text: Y.Text, named: Deletes): Y.Item[] => {
  const items: Y.Item[] = [];
  yjsOf(text).transact((transaction) => {
    Y.iterateDeletedStructs(transaction, named, (struct) => {
      if (struct instanceof Y.Item && struct.parent === text && struct.countable) items.push(struct);
    });
  });
  return items;
};

/** The letters, atoms and markers of a text that some deletes took. */
export const goneIn = (text: Y.Text, deletes: Deletes): IdRun[] => itemsIn(text, deletes).filter(({ deleted }) => deleted).map(runOfItem);

/** Follows what Yjs's undo and redo wrote again, from a letter to the last, with the letters around it that go the same way. */
const lastIn = (yjs: Y.Doc): ((id: Y.ID) => Lead) => (id) => {
  let [first, before, after] = [id, Infinity, Infinity];
  for (;;) {
    const { id: start, length, redone } = Y.getItem(yjs.store, first);
    before = Math.min(before, first.clock - start.clock);
    after = Math.min(after, start.clock + length - first.clock);
    if (!redone) return { client: id.client, from: id.clock - before, to: id.clock + after, first: Y.createID(first.client, first.clock - before) };
    first = Y.createID(redone.client, redone.clock + first.clock - start.clock);
  }
};

/** Finds the letter that stands for each letter now: the last that Yjs's undo or redo wrote again for it. */
export const standingNow = (yjs: Y.Doc): ((id: Y.ID) => Y.ID) => leadingTo(lastIn(yjs));

/** The runs of letters that stand for those of an item and are still there. */
const standingFor = (yjs: Y.Doc, { id: { client, clock: from }, length }: Y.Item): IdRun[] => {
  const [leadOf, runs]: [(id: Y.ID) => Lead, IdRun[]] = [lastIn(yjs), []];
  let clock = from;
  while (clock < from + length) {
    const lead = leadOf(Y.createID(client, clock));
    const [start, to] = [lead.first.clock + clock - lead.from, Math.min(lead.to, from + length)];
    if (!Y.getItem(yjs.store, lead.first).deleted) runs.push({ client: lead.first.client, from: start, to: start + to - clock });
    clock = to;
  }
  return runs;
};

/** The letters, atoms and markers of a text that some changes wrote, and that are still there. */
export const standingIn = (text: Y.Text, changes: readonly Undone[]): IdRun[] =>
  changes.flatMap(({ insertions }) => itemsIn(text, insertions)).flatMap((item) => standingFor(yjsOf(text), item));

const runsOf = ({ clients }: Deletes): IdRun[] => [...clients].flatMap(([client, ranges]) => ranges.map(({ clock, len }) => ({ client, from: clock, to: clock + len })));

const naming = (runs: readonly IdRun[]): Deletes =>
  Object.assign(Y.createDeleteSet(), {
    clients: new Map([...joinedBy(runs)].map(([client, own]) => [client, own.map(({ from, to }) => ({ clock: from, len: to - from }))])),
  });

/** What a change names, without some letters. */
const without = (named: Deletes, letters: readonly Y.ID[]): Deletes => {
  if (letters.length === 0) return named;
  const isLeftOut = isWithin(letters.map(runOf));
  return naming(runsOf(named).flatMap(idsIn).filter((id) => !isLeftOut(id)).map(runOf));
};

/** What a change names, and some letters more. */
const withMore = (named: Deletes, letters: readonly Y.ID[]): Deletes => (letters.length === 0 ? named : naming([...runsOf(named), ...letters.map(runOf)]));

/** What a person did at once, as it is to be taken back beside what others did since. */
const besideOthers = (text: Y.Text, [{ sameOf, all, named }, together]: [Copies, readonly Undone[]]): Undone[] => {
  const readIn = (names: Deletes): LetterRead[] => itemsIn(text, names).filter((item) => named.has(item)).flatMap((item) => lettersOf(item, 0));
  const isOwn = isWithin(standingIn(text, together));
  const pairs = together.map((one) => ({ ...one, taken: readIn(one.deletions).map((letter) => ({ id: letter.id, same: sameOf(letter) })) }));
  const moved = new Set(pairs.flatMap(({ taken }) => taken.map(({ same }) => same)));
  return pairs.map(({ deletions, insertions, taken }) => ({
    deletions: without(deletions, taken.filter(({ same }) => all.get(same)?.every(({ id }) => !isOwn(id)) === true).map(({ id }) => id)),
    insertions: withMore(insertions, readIn(insertions).map(sameOf).filter((same) => !moved.has(same)).flatMap((same) => all.get(same) ?? []).map(({ id }) => id)),
  }));
};

/**
 * Changes that an undo or redo is to take back, each with those that go with it, as others have left their letters. What
 * a person wrote goes in every copy, wherever others put it. What they moved or deleted comes back, but for the letters
 * that stand only in copies that others wrote since: those stay where the others put them. Changes that take a copy of
 * their own away always bring one back, for the Store may have left that one alone.
 */
export const undoneNow = (text: Y.Text, changes: readonly (readonly Undone[])[]): Undone[] => {
  const copies = copiesOf(text);
  return copies.all.size === 0 ? changes.flat() : changes.flatMap((together) => besideOthers(text, [copies, together]));
};
