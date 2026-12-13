import * as Y from "yjs";
import { type Again, entriesIn, isMarker, keyOf, type Letter, lettersIn, runOfNew, yjsOf } from "./again.js";
import { byKey, type IdRun, isWithin, joinedBy } from "./ranges.js";
import { rootsOf } from "./roots.js";
import { allWritten, AT_ONCE, deleted, type TextWrite } from "./writing.js";

/** The letters that an entry says are replaced. */
export const runOfOld = ({ client, clock, length }: Again): IdRun => ({ client, from: clock, to: clock + length });

/** The items of some letters. None is looked at twice, however many runs name it. */
const itemsOf = (yjs: Y.Doc, runs: readonly IdRun[]): Set<unknown> => {
  const items = new Set<unknown>();
  for (const { client, from, to } of [...joinedBy(runs).values()].flat()) {
    let clock = from;
    while (clock < to) {
      const item = Y.getItem(yjs.store, Y.createID(client, clock));
      items.add(item);
      clock = item.id.clock + item.length;
    }
  }
  return items;
};

/** The letters that a text has now in some items. */
const lettersAmong = (text: Y.Text, items: ReadonlySet<unknown>): Letter[] => (items.size === 0 ? [] : lettersIn(text, (item) => items.has(item)));

/** A letter, and what it reads. */
export type LetterRead = Pick<Letter, "id" | "letter">;

/**
 * What the copies of one letter have in common. One that is said to be another letter than it reads is no copy of it,
 * so that no entry deletes the words of others.
 */
const samesOf = (yjs: Y.Doc): ((read: LetterRead) => string) => {
  const rootOf = rootsOf(yjs);
  return ({ id, letter }) => `${keyOf(rootOf(id))} ${letter}`;
};

/** The items of the letters that may have copies: those that entries say are written again, and those they replace. */
const namedIn = (yjs: Y.Doc): Set<unknown> => itemsOf(yjs, entriesIn(yjs).flatMap((again) => [runOfNew(again), runOfOld(again)]));

/** The copies that a text has of its letters at one time, by what those of one letter have in common. */
export interface Copies {
  sameOf: (read: LetterRead) => string;
  all: ReadonlyMap<string, readonly Letter[]>;
  /** The items of all letters that have copies or had them. */
  named: ReadonlySet<unknown>;
}

/** Looks through a text for copies, once for all that is asked of them. */
export const copiesOf = (text: Y.Text): Copies => {
  const [sameOf, named] = [samesOf(yjsOf(text)), namedIn(yjsOf(text))];
  return { sameOf, named, all: byKey(lettersAmong(text, named), sameOf) };
};

/** What takes letters out of a text, from the last to the first. */
export const takenOut = (text: Y.Text, letters: readonly Letter[]): TextWrite[] => letters.toReversed().flatMap(({ at }) => deleted(text, [at, 1]));

/**
 * Leaves one copy of each letter: the first that none was written in place of. Only a Store chooses among copies.
 * Returns whether the marker of a block went.
 */
export const onceEach = (text: Y.Text): boolean => {
  const yjs = yjsOf(text);
  const [copies, sameOf, isReplaced] = [lettersAmong(text, namedIn(yjs)), samesOf(yjs), isWithin(entriesIn(yjs).map(runOfOld))];
  const stays = new Map<string, Letter>();
  for (const copy of [...copies.filter(({ id }) => !isReplaced(id)), ...copies]) {
    const same = sameOf(copy);
    if (!stays.has(same)) stays.set(same, copy);
  }
  const others = copies.filter((copy) => stays.get(sameOf(copy)) !== copy);
  allWritten(yjs, [takenOut(text, others), AT_ONCE]);
  return others.some(isMarker);
};

/** The copies that a text has of letters that a person took away, when none of them was written again by now. */
export const othersOf = (text: Y.Text, { gone, isNew }: { gone: readonly LetterRead[]; isNew: (id: Y.ID) => boolean }): Letter[] => {
  if (gone.length === 0) return [];
  const { sameOf, all } = copiesOf(text);
  const copies = [...new Set(gone.map(sameOf))].map((same) => all.get(same) ?? []);
  return copies.filter((ofOne) => !ofOne.some(({ id }) => isNew(id))).flat().toSorted((one, other) => one.at - other.at);
};
