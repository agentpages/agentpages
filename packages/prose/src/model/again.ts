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

const KEY = /^(0|[1-9]\d*)\.(0|[1-9]\d*)$/u;
const VALUE = /^([1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u;

const numbersIn = (pattern: RegExp, text: unknown): number[] => (typeof text === "string" ? (pattern.exec(text) ?? []).slice(1).map(Number) : []);

/** What an entry says, or null for one that says nothing. */
export const againIn = (key: unknown, value: unknown): Again | null => {
  const [[by, copy], [length, client, clock]] = [numbersIn(KEY, key), numbersIn(VALUE, value)];
  if (by === undefined || copy === undefined || length === undefined || client === undefined || clock === undefined) return null;
  return { by, copy, length, client, clock };
};

/** The Yjs document that a text is in. */
export const yjsOf = ({ doc }: Y.Text): Y.Doc => {
  if (doc === null) throw new TypeError("The text is in no document.");
  return doc;
};

/** The letters of a document that are written again of others. */
export const againOf = (yjs: Y.Doc): Y.Map<unknown> => yjs.getMap(AGAIN);

/** The letter that a letter is written again of, or itself. */
type RootOf = (id: Y.ID) => Y.ID;

const entriesIn = (yjs: Y.Doc): Again[] => [...againOf(yjs).entries()].flatMap(([key, value]) => againIn(key, value) ?? []);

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

/** The last of some things in order that begins at a clock or before it. */
export const lastUpTo = <T>(things: readonly T[], [clock, startOf]: [number, (thing: T) => number]): T | undefined => {
  let [low, high] = [0, things.length];
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    const thing = things[middle];
    if (thing !== undefined && startOf(thing) <= clock) low = middle + 1;
    else high = middle;
  }
  return things[low - 1];
};

/** Reads which letter each letter of a document is. */
export const rootsOf = (yjs: Y.Doc): RootOf => {
  const entries = saidIn(yjs);
  return (id) => {
    const again = lastUpTo(entries.get(id.client) ?? [], [id.clock, ({ copy }) => copy]);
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

/** The ids of so many letters of a text from a place on, all of one block. */
export const idsAt = (text: Y.Text, [at, length]: [number, number]): Y.ID[] => {
  const { item: first } = Y.createRelativePositionFromTypeIndex(text, at);
  const ids: Y.ID[][] = [];
  let left = length;
  for (let item = first === null ? null : itemOf(yjsOf(text), first); item !== null && left > 0; item = item.right) {
    if (item.deleted || !item.countable) continue;
    const skipped = ids.length === 0 && first !== null ? first.clock - item.id.clock : 0;
    const some = idsOf(item).slice(skipped, skipped + left);
    ids.push(some);
    left -= some.length;
  }
  return ids.flat();
};

/** A letter, an atom or a marker of a text, and where it is. */
export interface Letter {
  id: Y.ID;
  at: number;
  letter: string;
}

/** The first item of a text, gone or not. */
const firstOf = (text: Y.Text): Y.Item | null => {
  const { item } = Y.createRelativePositionFromTypeIndex(text, 0);
  let first = item === null ? null : itemOf(yjsOf(text), item);
  while (first?.left) first = first.left;
  return first;
};

/** Whether the content of an item is letters or an atom, and no marker. */
export const isOfWords = (content: Y.Item["content"]): content is Y.ContentString | Y.ContentEmbed => content instanceof Y.ContentString || content instanceof Y.ContentEmbed;

/** What a letter reads, or an atom says. A marker says nothing: it is the same block whatever kind it has now. */
const letterOf = (content: Y.Item["content"], offset: number): string => {
  if (content instanceof Y.ContentString) return content.str.charAt(offset);
  return content instanceof Y.ContentEmbed ? JSON.stringify(content.embed) : "";
};

/** The letters, atoms and markers of a text that are there, in the items asked for. */
export const lettersIn = (text: Y.Text, isAsked: (item: Y.Item) => boolean = () => true): Letter[] => {
  const letters: Letter[][] = [];
  let at = 0;
  for (let item = firstOf(text); item !== null; item = item.right) {
    if (item.deleted || !item.countable) continue;
    const [{ content }, start] = [item, at];
    if (isAsked(item)) letters.push(idsOf(item).map((id, offset) => ({ id, at: start + offset, letter: letterOf(content, offset) })));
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

const nameOf = ({ client, clock }: Y.ID): string => `${String(client)}.${String(clock)}`;

/** A letter that entries name, and which it is. */
interface Same extends Letter {
  same: string;
}

/**
 * The letters of a text that entries name. One that is said to be another letter than it reads is not the same as that
 * one, so that no entry deletes the words of others.
 */
const samesIn = (text: Y.Text): Same[] => {
  const [rootOf, named] = [rootsOf(yjsOf(text)), namedIn(yjsOf(text))];
  return lettersIn(text, (item) => named.has(item)).map(({ id, at, letter }) => ({ id, at, letter, same: `${nameOf(rootOf(id))} ${letter}` }));
};

const takenOut = (text: Y.Text, copies: readonly Letter[]): void => {
  for (const { at } of copies.toReversed()) text.delete(at, 1);
};

/** Leaves the first of letters that are the same letter, and deletes the others. */
export const onceEach = (text: Y.Text): void => {
  const seen = new Set<string>();
  const copies = samesIn(text).filter(({ same }) => {
    const isCopy = seen.has(same);
    seen.add(same);
    return isCopy;
  });
  takenOut(text, copies);
};

/** Deletes of some letters those that stand elsewhere in the text too. */
export const onlyMissing = (text: Y.Text, ids: readonly Y.ID[]): void => {
  const asked = new Set(ids.map(nameOf));
  const isAsked = ({ id }: Letter): boolean => asked.has(nameOf(id));
  const letters = samesIn(text);
  const standing = new Set(letters.filter((letter) => !isAsked(letter)).map(({ same }) => same));
  takenOut(text, letters.filter((letter) => isAsked(letter) && standing.has(letter.same)));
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
  copies
    .toSorted((one, other) => one.now.client - other.now.client || one.now.clock - other.now.clock)
    .reduce<Again[]>((runs, { now, root }) => {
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
