import * as Y from "yjs";
import { AGAIN } from "./names.js";
import { type IdRun, idsIn, isWithin, runOfItem } from "./ranges.js";
import { type ChipName, CHIPS } from "./schema.js";
import { entryWritten, type YjsWrite } from "./writing.js";

/**
 * That the letters of the client `by` from the clock `copy` on, `length` of them, were written in place of those of
 * `client` from `clock` on. It is an entry of the map `again`: `by.copy`, and `length.client.clock`.
 */
export interface Again {
  by: number;
  copy: number;
  length: number;
  client: number;
  clock: number;
}

/** A key and a value, with a space between. */
const ENTRY = /^(0|[1-9]\d*)\.(0|[1-9]\d*) ([1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/gu;

const isText = (value: unknown): value is string => typeof value === "string";

/** What an entry says: one thing, or nothing. */
const againIn = (key: unknown, value: unknown): Again[] =>
  [value]
    .filter(isText)
    .flatMap((said) => Array.from(`${String(key)} ${said}`.matchAll(ENTRY)))
    .map(([, by, copy, length, client, clock]) => ({ by: Number(by), copy: Number(copy), length: Number(length), client: Number(client), clock: Number(clock) }));

/** The Yjs document that a text is in. */
export const yjsOf = ({ doc }: Y.Text): Y.Doc => {
  if (doc === null) throw new TypeError("The text is in no document.");
  return doc;
};

/** The letters of a document that are written again of others. */
export const againOf = (yjs: Y.Doc): Y.Map<unknown> => yjs.getMap(AGAIN);

/** What an item says, when it is an entry of that map: one thing, or nothing. */
export const saidBy = (yjs: Y.Doc, { parent, parentSub }: Y.Item): Again[][] => (parent === againOf(yjs) ? [againIn(parentSub, againOf(yjs).get(String(parentSub)))] : []);

/** Every entry of a document. */
export const entriesIn = (yjs: Y.Doc): Again[] => [...againOf(yjs).entries()].flatMap(([key, value]) => againIn(key, value));

/** The letters that an entry says are written again. */
export const runOfNew = ({ by, copy, length }: Again): IdRun => ({ client: by, from: copy, to: copy + length });

/** An id of a letter as text. */
export const keyOf = ({ client, clock }: Y.ID): string => `${String(client)}.${String(clock)}`;

const isSame = (one: Y.ID, other: Y.ID): boolean => one.client === other.client && one.clock === other.clock;

export const itemOf = (yjs: Y.Doc, id: Y.ID): Y.Item | null => {
  const struct = Y.getItem(yjs.store, id);
  return struct instanceof Y.Item ? struct : null;
};

/** A letter, an atom or a marker of a text, and where it is. */
export interface Letter {
  id: Y.ID;
  at: number;
  /** What a letter reads, or an atom says. A marker says nothing: it is the same block whatever kind it has now. */
  letter: string | null;
}

const isChipEmbed = (embed: object): embed is { kind: ChipName } => "kind" in embed && CHIPS.some((chip) => chip === embed.kind);

/** What a letter reads, or an atom says. A chip says only its kind: it stays the same whatever it points to now. */
export const letterOf = (content: Y.Item["content"] | undefined, offset: number): string | null => {
  if (content instanceof Y.ContentString) return content.str.charAt(offset);
  return content instanceof Y.ContentEmbed ? JSON.stringify(isChipEmbed(content.embed) ? content.embed.kind : content.embed) : null;
};

export const isMarker = ({ letter }: Pick<Letter, "letter">): boolean => letter === null;

/** The letters of an item. */
export const idsOf = (item: Pick<Y.Item, "id" | "length">): Y.ID[] => idsIn(runOfItem(item));

/** The letters of an item, the first of them at a place. */
export const lettersOf = (item: Y.Item, at: number): Letter[] => idsOf(item).map((id, offset) => ({ id, at: at + offset, letter: letterOf(item.content, offset) }));

/** The items of a text that are there, from the one at a place on, and where each begins. */
const itemsFrom = function* (text: Y.Text, start: number): Generator<[item: Y.Item, at: number]> {
  const { item: id } = Y.createRelativePositionFromTypeIndex(text, start);
  if (id === null) return;
  let item: Y.Item | null = Y.getItem(yjsOf(text).store, id);
  let at = start - (id.clock - item.id.clock);
  while (item !== null) {
    if (!item.deleted && item.countable) {
      yield [item, at];
      at += item.length;
    }
    item = item.right;
  }
};

/** The letters, atoms and markers of a text that are there, in the items asked for. */
export const lettersIn = (text: Y.Text, isAsked: (item: Y.Item) => boolean = () => true): Letter[] =>
  [...itemsFrom(text, 0)].filter(([item]) => isAsked(item)).flatMap(([item, at]) => lettersOf(item, at));

/** The letters, atoms and markers of a text from a place on, one by one. */
const lettersFrom = function* (text: Y.Text, start: number): Generator<Letter> {
  for (const [item, from] of itemsFrom(text, start)) yield* lettersOf(item, from).filter(({ at }) => at >= start);
};

/** So many letters, atoms and markers of a text from a place on. */
export const lettersAt = (text: Y.Text, [start, length]: [number, number]): Letter[] => {
  const letters: Letter[] = [];
  for (const letter of lettersFrom(text, start)) {
    if (letters.length === length) break;
    letters.push(letter);
  }
  return letters;
};

/** The ids of so many letters of a text from a place on. */
export const idsAt = (text: Y.Text, range: [number, number]): Y.ID[] => lettersAt(text, range).map(({ id }) => id);

/** A letter written again, and the one it was written in place of, which may be written again itself. */
export interface Rewritten {
  now: Y.ID;
  was: Y.ID;
}

/** Whether a letter written again goes on where an entry ends. An entry never names its own letters. */
const isNext = ({ by, copy, length, client, clock }: Again, { now, was }: Rewritten): boolean =>
  isSame(now, Y.createID(by, copy + length)) && isSame(was, Y.createID(client, clock + length)) && !isSame(was, Y.createID(by, copy));

/** Letters written again, in runs that one entry says. */
const runsOf = (copies: readonly Rewritten[]): Again[] =>
  copies.reduce<Again[]>((runs, { now, was }) => {
    const last = runs.at(-1);
    if (last !== undefined && isNext(last, { now, was })) last.length += 1;
    else runs.push({ by: now.client, copy: now.clock, length: 1, client: was.client, clock: was.clock });
    return runs;
  }, []);

const entryOf = (yjs: Y.Doc, { by, copy, length, client, clock }: Again): YjsWrite =>
  entryWritten(againOf(yjs), [keyOf(Y.createID(by, copy)), `${String(length)}.${String(client)}.${String(clock)}`]);

/** The id of the next letter that the writer of a document writes. */
export const nextOf = (yjs: Y.Doc): Y.ID => Y.createID(yjs.clientID, Y.getState(yjs.store, yjs.clientID));

/** Whether a letter was written when one was the next that its writer would write, or later. */
export const isSince = (next: Y.ID): ((id: Y.ID) => boolean) => ({ client, clock }) => client === next.client && clock >= next.clock;

/** The letters, atoms and markers that a document has written since a clock of its own. */
const writtenSince = (yjs: Y.Doc, clock: number): Y.ID[] => {
  const ids: Y.ID[][] = [];
  for (let at = clock; at < Y.getState(yjs.store, yjs.clientID); ) {
    const item = Y.getItem(yjs.store, Y.createID(yjs.clientID, at));
    if (item instanceof Y.Item && item.countable && item.parentSub === null) ids.push(idsOf(item));
    at = item.id.clock + item.length;
  }
  return ids.flat();
};

/** Writes, and answers the letters, atoms and markers that it put in. */
export const writtenBy = (yjs: Y.Doc, write: () => void): Y.ID[] => {
  const since = Y.getState(yjs.store, yjs.clientID);
  write();
  return writtenSince(yjs, since);
};

/** Writes letters, says at once which they are written again for, and answers them. */
export const writtenAgain = (yjs: Y.Doc, [write, { length, original }]: [() => void, { length: number; original: Y.ID }]): Y.ID[] => {
  const ids = writtenBy(yjs, write);
  const [first] = ids;
  if (first !== undefined) entryOf(yjs, { by: first.client, copy: first.clock, length, client: original.client, clock: original.clock }).act();
  return ids;
};

/** What says of letters written again in place of which they are. What is said of a letter stays said. */
export const sayAgain = (yjs: Y.Doc, copies: readonly Rewritten[]): YjsWrite[] => {
  const isSaid = isWithin(entriesIn(yjs).map(runOfNew));
  const unsaid = copies.filter(({ now, was }) => !isSaid(now) && !isSame(now, was));
  return runsOf(unsaid).map((again) => entryOf(yjs, again));
};
