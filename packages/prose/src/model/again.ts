import * as Y from "yjs";
import { AGAIN } from "./names.js";

/**
 * That the letters of the client `by` from the clock `copy` on, `length` of them, are those of `client` from `clock` on,
 * written again. It is an entry of the map `again`: `by.copy`, and `length.client.clock`.
 */
export interface Again {
  by: number;
  copy: number;
  length: number;
  client: number;
  clock: number;
}

/** A key and a value, with a space between. */
const ENTRY = /^(0|[1-9]\d*)\.(0|[1-9]\d*) ([1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u;

/** What an entry says: one thing, or nothing. */
export const againIn = (key: unknown, value: unknown): Again[] => {
  const said = typeof value === "string" ? ENTRY.exec(`${String(key)} ${value}`) : null;
  return said === null ? [] : [{ by: Number(said[1]), copy: Number(said[2]), length: Number(said[3]), client: Number(said[4]), clock: Number(said[5]) }];
};

export const docOf = ({ doc }: Y.Text): Y.Doc => {
  if (doc === null) throw new TypeError("The text is in no document.");
  return doc;
};

/** The letters of a document that are written again of others. */
export const againOf = (yjs: Y.Doc): Y.Map<unknown> => yjs.getMap(AGAIN);

/** The letter that a letter is written again of, or itself. */
type RootOf = (id: Y.ID) => Y.ID;

const entriesIn = (yjs: Y.Doc): Again[] => [...againOf(yjs).entries()].flatMap(([key, value]) => againIn(key, value));

/** What is said of the letters of each client, from the first clock to the last. */
const saidIn = (yjs: Y.Doc): Map<number, Again[]> => {
  const byClient = new Map<number, Again[]>();
  for (const again of entriesIn(yjs).toSorted((one, other) => one.copy - other.copy)) {
    const said = byClient.get(again.by);
    if (said === undefined) byClient.set(again.by, [again]);
    else said.push(again);
  }
  return byClient;
};

/** The last of some entries that begins at a clock or before it. */
const entryAt = (entries: readonly Again[], clock: number): Again | undefined => {
  let [low, high] = [0, entries.length];
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((entries[middle]?.copy ?? 0) <= clock) low = middle + 1;
    else high = middle;
  }
  return entries[low - 1];
};

/** Reads which letter each letter of a document is. */
const rootsOf = (yjs: Y.Doc): RootOf => {
  const entries = saidIn(yjs);
  return (id) => {
    const again = entryAt(entries.get(id.client) ?? [], id.clock);
    const isSaid = again !== undefined && id.clock < again.copy + again.length;
    return isSaid ? Y.createID(again.client, again.clock + id.clock - again.copy) : id;
  };
};

const isSame = (one: Y.ID, other: Y.ID): boolean => one.client === other.client && one.clock === other.clock;

export const itemOf = (yjs: Y.Doc, id: Y.ID): Y.Item | null => {
  const struct = Y.getItem(yjs.store, id);
  return struct instanceof Y.Item ? struct : null;
};

export const idsOf = ({ id, length }: Y.Item): Y.ID[] => Array.from({ length }, (_, offset) => Y.createID(id.client, id.clock + offset));

/** A letter of a text, and where it is. */
export interface Letter {
  id: Y.ID;
  at: number;
  letter: string;
}

/** The item at a place of a text: one, or none at its end. */
export const itemsAt = (text: Y.Text, at: number): Y.Item[] => {
  const { item } = Y.createRelativePositionFromTypeIndex(text, at);
  const found = item === null ? null : itemOf(docOf(text), item);
  return found === null ? [] : [found];
};

/** The letters of a text that are there, in the items asked for. */
export const lettersIn = (text: Y.Text, isAsked: (item: Y.Item) => boolean = () => true): Letter[] => {
  const letters: Letter[][] = [];
  let at = 0;
  for (let [item = null]: (Y.Item | null)[] = itemsAt(text, 0); item !== null; item = item.right) {
    if (item.deleted || !item.countable) continue;
    const [{ content }, start] = [item, at];
    if (content instanceof Y.ContentString && isAsked(item)) letters.push(idsOf(item).map((id, offset) => ({ id, at: start + offset, letter: content.str.charAt(offset) })));
    at += item.length;
  }
  return letters.flat();
};

/** Some letters of a client, by their clocks from `from` up to `to`. */
interface Range {
  client: number;
  from: number;
  to: number;
}

/** The items of the letters that entries name: those written again, and those they are. No item is looked at twice, however many entries name it. */
const namedIn = (yjs: Y.Doc): Set<unknown> => {
  const [items, reached] = [new Set<unknown>(), new Map<number, number>()];
  const ranges = entriesIn(yjs).flatMap(({ by, copy, length, client, clock }): Range[] => [
    { client: by, from: copy, to: copy + length },
    { client, from: clock, to: clock + length },
  ]);
  for (const { client, from, to } of ranges.toSorted((one, other) => one.from - other.from)) {
    let clock = Math.max(from, reached.get(client) ?? 0);
    while (clock < to) {
      const item = Y.getItem(yjs.store, Y.createID(client, clock));
      items.add(item);
      clock = item.id.clock + item.length;
    }
    reached.set(client, clock);
  }
  return items;
};

/**
 * Leaves the first of letters that are the same letter, and deletes the others. One that is said to be another letter
 * than it reads is not the same, so that no entry deletes the words of others.
 */
export const onceEach = (text: Y.Text): void => {
  const [seen, rootOf, named] = [new Set<string>(), rootsOf(docOf(text)), namedIn(docOf(text))];
  const copies = lettersIn(text, (item) => named.has(item)).filter(({ id, letter }) => {
    const { client, clock } = rootOf(id);
    const key = `${String(client)}.${String(clock)} ${letter}`;
    const isCopy = seen.has(key);
    seen.add(key);
    return isCopy;
  });
  for (const { at } of copies.toReversed()) text.delete(at, 1);
};

/** A letter written again, and the letter it was, which may be written again itself. */
export interface Rewritten {
  now: Y.ID;
  was: Y.ID;
}

/** A letter written again, and the first letter it was. */
interface Rooted {
  now: Y.ID;
  root: Y.ID;
}

/** Letters written again, in runs that one entry says. */
const runsOf = (copies: readonly Rooted[]): Again[] =>
  copies.reduce<Again[]>((runs, { now, root }) => {
    const last = runs.at(-1);
    const isNext = last !== undefined && isSame(now, Y.createID(last.by, last.copy + last.length)) && isSame(root, Y.createID(last.client, last.clock + last.length));
    if (isNext) last.length += 1;
    else runs.push({ by: now.client, copy: now.clock, length: 1, client: root.client, clock: root.clock });
    return runs;
  }, []);

/** Says of letters written again which letters they are. What is said of a letter stays said. */
export const sayAgain = (yjs: Y.Doc, copies: readonly Rewritten[]): void => {
  const rootOf = rootsOf(yjs);
  const unsaid = copies.map(({ now, was }) => ({ now, root: rootOf(was) })).filter(({ now, root }) => isSame(rootOf(now), now) && !isSame(now, root));
  for (const { by, copy, length, client, clock } of runsOf(unsaid)) againOf(yjs).set(`${String(by)}.${String(copy)}`, `${String(length)}.${String(client)}.${String(clock)}`);
};
