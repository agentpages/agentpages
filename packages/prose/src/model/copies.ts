import * as Y from "yjs";
import { type Again, entriesIn, keyOf, type Letter, lettersIn, yjsOf } from "./again.js";
import { type IdRun, isWithin, joinedBy } from "./ranges.js";
import { rootsOf } from "./roots.js";
import { allWritten, AT_ONCE, deleted, type TextWrite } from "./writing.js";

/** The letters that an entry says are replaced. */
export const runOfOld = ({ client, clock, length }: Again): IdRun => ({ client, from: clock, to: clock + length });

const runOfNew = ({ by, copy, length }: Again): IdRun => ({ client: by, from: copy, to: copy + length });

/** The items of the letters that entries name: those written again, and those they replace. No item is looked at twice, however many entries name it. */
const namedIn = (yjs: Y.Doc): Set<unknown> => {
  const items = new Set<unknown>();
  for (const { client, from, to } of [...joinedBy(entriesIn(yjs).flatMap((again) => [runOfNew(again), runOfOld(again)])).values()].flat()) {
    let clock = from;
    while (clock < to) {
      const item = Y.getItem(yjs.store, Y.createID(client, clock));
      items.add(item);
      clock = item.id.clock + item.length;
    }
  }
  return items;
};

/** A letter, and what it reads. */
export type LetterRead = Pick<Letter, "id" | "letter">;

/**
 * What the copies of one letter have in common. One that is said to be another letter than it reads is no copy of it,
 * so that no entry deletes the words of others.
 */
export const samesOf = (yjs: Y.Doc): ((read: LetterRead) => string) => {
  const rootOf = rootsOf(yjs);
  return ({ id, letter }) => `${keyOf(rootOf(id))} ${letter}`;
};

/** The letters of a text that may have copies. */
export const copiedIn = (text: Y.Text): Letter[] => {
  const named = namedIn(yjsOf(text));
  return named.size === 0 ? [] : lettersIn(text, (item) => named.has(item));
};

/** What takes letters out of a text, from the last to the first. */
export const takenOut = (text: Y.Text, letters: readonly Letter[]): TextWrite[] => letters.toReversed().flatMap(({ at }) => deleted(text, [at, 1]));

/** Leaves one copy of each letter: the first that none was written in place of. Only a Store chooses among copies. */
export const onceEach = (text: Y.Text): void => {
  const yjs = yjsOf(text);
  const [copies, sameOf, isReplaced] = [copiedIn(text), samesOf(yjs), isWithin(entriesIn(yjs).map(runOfOld))];
  const stays = new Map<string, Letter>();
  for (const copy of [...copies.filter(({ id }) => !isReplaced(id)), ...copies]) {
    const same = sameOf(copy);
    if (!stays.has(same)) stays.set(same, copy);
  }
  allWritten(yjs, [takenOut(text, copies.filter((copy) => stays.get(sameOf(copy)) !== copy)), AT_ONCE]);
};

/** The copies that a text has of letters that a person took away, when they did not write them again. */
export const othersOf = (text: Y.Text, { gone, isNew }: { gone: readonly LetterRead[]; isNew: (id: Y.ID) => boolean }): Letter[] => {
  const copies = gone.length === 0 ? [] : copiedIn(text);
  const sameOf = samesOf(yjsOf(text));
  const asked = new Set(gone.map(sameOf));
  for (const copy of copies) {
    if (isNew(copy.id)) asked.delete(sameOf(copy));
  }
  return copies.filter((copy) => asked.has(sameOf(copy)));
};
