import * as Y from "yjs";
import { type Again, againOf, entriesIn, idsOf, keyOf, type Letter, letterOf, lettersIn, yjsOf } from "./again.js";
import { type IdRun, isWithin, joinedBy } from "./ranges.js";
import { rootsOf } from "./roots.js";

const runOfOld = ({ client, clock, length }: Again): IdRun => ({ client, from: clock, to: clock + length });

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

type Read = Pick<Letter, "id" | "letter">;

/**
 * What the copies of one letter have in common. One that is said to be another letter than it reads is no copy of it,
 * so that no entry deletes the words of others.
 */
const samesOf = (yjs: Y.Doc): ((read: Read) => string) => {
  const rootOf = rootsOf(yjs);
  return ({ id, letter }) => `${keyOf(rootOf(id))} ${letter}`;
};

/** The letters of a text that may have copies. */
const copiedIn = (text: Y.Text): Letter[] => {
  const named = namedIn(yjsOf(text));
  return lettersIn(text, (item) => named.has(item));
};

const takenOut = (text: Y.Text, letters: readonly Letter[]): void => {
  for (const { at } of letters.toReversed()) text.delete(at, 1);
};

/** Leaves one copy of each letter: the first that none was written in place of. Only a Store chooses among copies. */
export const onceEach = (text: Y.Text): void => {
  const yjs = yjsOf(text);
  const [copies, sameOf, isReplaced] = [copiedIn(text), samesOf(yjs), isWithin(entriesIn(yjs).map(runOfOld))];
  const stays = new Map<string, Letter>();
  for (const copy of [...copies.filter(({ id }) => !isReplaced(id)), ...copies]) {
    const same = sameOf(copy);
    if (!stays.has(same)) stays.set(same, copy);
  }
  takenOut(text, copies.filter((copy) => stays.get(sameOf(copy)) !== copy));
};

/** The letters, atoms and markers of a text that some deletes took. */
export const goneIn = (text: Y.Text, deletes: Y.Transaction["deleteSet"]): Read[] => {
  const gone: Read[][] = [];
  yjsOf(text).transact((transaction) => {
    Y.iterateDeletedStructs(transaction, deletes, (struct) => {
      if (!(struct instanceof Y.Item) || struct.parent !== text || !struct.deleted || !struct.countable) return;
      gone.push(idsOf(struct).map((id, offset) => ({ id, letter: letterOf(struct.content, offset) })));
    });
  });
  return gone.flat();
};

/** Takes out every copy of letters that a person took away, but of those they wrote again. Returns whether there was any. */
export const everyCopyOut = (text: Y.Text, { gone, isNew }: { gone: readonly Read[]; isNew: (id: Y.ID) => boolean }): boolean => {
  const [copies, sameOf] = [copiedIn(text), samesOf(yjsOf(text))];
  const asked = new Set(gone.map(sameOf));
  for (const copy of copies) {
    if (isNew(copy.id)) asked.delete(sameOf(copy));
  }
  const others = copies.filter((copy) => asked.has(sameOf(copy)));
  takenOut(text, others);
  return others.length > 0;
};

/** Takes out every copy of what a change took away and did not write again. */
export const othersOut = (text: Y.Text, { doc: yjs, deleteSet, beforeState }: Y.Transaction): boolean => {
  if (againOf(yjs).size === 0 || deleteSet.clients.size === 0) return false;
  return everyCopyOut(text, { gone: goneIn(text, deleteSet), isNew: ({ client, clock }) => client === yjs.clientID && clock >= (beforeState.get(client) ?? 0) });
};
