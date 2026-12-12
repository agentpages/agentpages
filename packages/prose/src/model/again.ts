import * as Y from "yjs";

/**
 * The attribute of letters written again, `by.copy.length.client.clock`: the letters of the client `by` from the clock
 * `copy` on, `length` of them, are those of `client` from `clock` on.
 */
export const AGAIN = "again";

const TAG = /^\d+\.\d+\.\d+\.\d+\.\d+$/u;

/** Whether a value is what `again` says. */
export const isTag = (value: unknown): value is string => typeof value === "string" && TAG.test(value);

/** A letter of a text, and the `again` it has. */
export interface Letter {
  item: Y.Item;
  offset: number;
  again: unknown;
}

interface Tag {
  by: number;
  copy: number;
  length: number;
  client: number;
  clock: number;
}

const tagIn = (tag: string): Tag => {
  const [by = 0, copy = 0, length = 0, client = 0, clock = 0] = tag.split(".").map(Number);
  return { by, copy, length, client, clock };
};

export const idOf = ({ item, offset }: Letter): Y.ID => Y.createID(item.id.client, item.id.clock + offset);

/** The letter that a letter is written again of, or itself. A tag that does not name the letter's own clocks is one it inherited. */
export const rootOf = (letter: Letter): Y.ID => {
  const id = idOf(letter);
  if (!isTag(letter.again)) return id;
  const { by, copy, length, client, clock } = tagIn(letter.again);
  const isOwn = by === id.client && id.clock >= copy && id.clock < copy + length;
  return isOwn ? Y.createID(client, clock + id.clock - copy) : id;
};

export const keyOf = ({ client, clock }: Y.ID): string => `${String(client)}.${String(clock)}`;

export const docOf = ({ doc }: Y.Text): Y.Doc => {
  if (doc === null) throw new TypeError("The text is in no document.");
  return doc;
};

export const itemOf = (text: Y.Text, id: Y.ID): Y.Item | null => {
  const struct = Y.getItem(docOf(text).store, id);
  return struct instanceof Y.Item ? struct : null;
};

/** The first item of a text, gone or not. */
const firstOf = (text: Y.Text): Y.Item | null => {
  const { item } = Y.createRelativePositionFromTypeIndex(text, 0);
  let first = item === null ? null : itemOf(text, item);
  while (first?.left) first = first.left;
  return first;
};

/** The format that sets `again` from an item on, if the item is one. */
const formatOf = ({ content, deleted }: Y.Item): Y.ContentFormat | null => (!deleted && content instanceof Y.ContentFormat && content.key === AGAIN ? content : null);

/** The letters of an item of letters, from a place of the text on. */
const lettersOf = (first: Letter, at: number): { letter: Letter; at: number }[] =>
  Array.from({ length: first.item.length }, (_, offset) => ({ letter: { ...first, offset }, at: at + offset }));

/** The letters of a text that are there, where they are, and what `again` they have. */
const lettersIn = (text: Y.Text): { letter: Letter; at: number }[] => {
  const letters: { letter: Letter; at: number }[][] = [];
  let [again, at]: [unknown, number] = [null, 0];
  for (let item = firstOf(text); item !== null; item = item.right) {
    again = formatOf(item)?.value ?? again;
    if (item.deleted || !item.countable) continue;
    if (item.content instanceof Y.ContentString) letters.push(lettersOf({ item, offset: 0, again }, at));
    at += item.length;
  }
  return letters.flat();
};

/** Where the letters are that are the same as earlier ones, from the last to the first. */
const copiesIn = (text: Y.Text): number[] => {
  const seen = new Set<string>();
  return lettersIn(text)
    .filter(({ letter }) => {
      const key = keyOf(rootOf(letter));
      const isCopy = seen.has(key);
      seen.add(key);
      return isCopy;
    })
    .map(({ at }) => at)
    .toReversed();
};

/** Leaves the first of letters that are the same letter, and deletes the others. It depends on no order. */
export const onceEach = (text: Y.Text): void => {
  for (const at of copiesIn(text)) text.delete(at, 1);
};

/** A letter written again: where it is, its id, and the letter it is written again of. */
export interface Again {
  at: number;
  now: Y.ID;
  root: Y.ID;
}

interface Run extends Again {
  length: number;
}

const follows = (id: Y.ID, [last, length]: [Y.ID, number]): boolean => id.client === last.client && id.clock === last.clock + length;

/** Letters written again in runs that one tag says. */
const runsOf = (agains: readonly Again[]): Run[] =>
  agains.reduce<Run[]>((runs, again) => {
    const last = runs.at(-1);
    const isNext = last !== undefined && last.at + last.length === again.at && follows(again.now, [last.now, last.length]) && follows(again.root, [last.root, last.length]);
    if (isNext) last.length += 1;
    else runs.push({ ...again, length: 1 });
    return runs;
  }, []);

/** Says of letters written again which letters they are. */
export const tagAt = (text: Y.Text, agains: readonly Again[]): void => {
  for (const { at, now, root, length } of runsOf(agains)) text.format(at, length, { [AGAIN]: `${keyOf(now)}.${String(length)}.${keyOf(root)}` });
};

/** The letters of a text by where they are. */
export const lettersAt = (text: Y.Text): Map<number, Letter> => new Map(lettersIn(text).map(({ letter, at }) => [at, letter]));
