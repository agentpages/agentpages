import * as Y from "yjs";
import { AGAIN } from "./names.js";
import { type IdRun, idsIn, isWithin, runOfItem } from "./ranges.js";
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
const ENTRY = /^(0|[1-9]\d*)\.(0|[1-9]\d*) ([1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u;

/** What an entry says, or null for one that says nothing. */
const againIn = (key: unknown, value: unknown): Again | null => {
  const said = typeof value === "string" ? ENTRY.exec(`${String(key)} ${value}`) : null;
  return said === null ? null : { by: Number(said[1]), copy: Number(said[2]), length: Number(said[3]), client: Number(said[4]), clock: Number(said[5]) };
};

/** The Yjs document that a text is in. */
export const yjsOf = ({ doc }: Y.Text): Y.Doc => {
  if (doc === null) throw new TypeError("The text is in no document.");
  return doc;
};

/** The letters of a document that are written again of others. */
export const againOf = (yjs: Y.Doc): Y.Map<unknown> => yjs.getMap(AGAIN);

/** What an item says, when it is an entry of that map: null for nothing. */
export const saidBy = (yjs: Y.Doc, { parent, parentSub }: Y.Item): (Again | null)[] => (parent === againOf(yjs) ? [againIn(parentSub, againOf(yjs).get(String(parentSub)))] : []);

/** Every entry of a document. */
export const entriesIn = (yjs: Y.Doc): Again[] => [...againOf(yjs).entries()].flatMap(([key, value]) => againIn(key, value) ?? []);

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
  letter: string;
}

/** The first item of a text, gone or not. */
const firstOf = (text: Y.Text): Y.Item | null => {
  const { item } = Y.createRelativePositionFromTypeIndex(text, 0);
  let first = item === null ? null : itemOf(yjsOf(text), item);
  while (first?.left) first = first.left;
  return first;
};

/** What a letter reads, or an atom says. A marker says nothing: it is the same block whatever kind it has now. */
const letterOf = (content: Y.Item["content"], offset: number): string => {
  if (content instanceof Y.ContentString) return content.str.charAt(offset);
  return content instanceof Y.ContentEmbed ? JSON.stringify(content.embed) : "";
};

export const isMarker = ({ letter }: Pick<Letter, "letter">): boolean => letter === "";

/** The letters of an item, the first of them at a place. */
export const lettersOf = (item: Y.Item, at: number): Letter[] => idsIn(runOfItem(item)).map((id, offset) => ({ id, at: at + offset, letter: letterOf(item.content, offset) }));

/** The letters, atoms and markers of a text that are there, in the items asked for. */
export const lettersIn = (text: Y.Text, isAsked: (item: Y.Item) => boolean = () => true): Letter[] => {
  const letters: Letter[][] = [];
  let at = 0;
  for (let item = firstOf(text); item !== null; item = item.right) {
    if (item.deleted || !item.countable) continue;
    if (isAsked(item)) letters.push(lettersOf(item, at));
    at += item.length;
  }
  return letters.flat();
};

/** So many letters, atoms and markers of a text from a place on. */
export const lettersAt = (text: Y.Text, [start, length]: [number, number]): Letter[] => {
  const { item: first } = Y.createRelativePositionFromTypeIndex(text, start);
  const letters: Letter[][] = [];
  let at = start;
  for (let item = first === null ? null : itemOf(yjsOf(text), first); item !== null && at < start + length; item = item.right) {
    if (item.deleted || !item.countable) continue;
    const skipped = at === start && first !== null ? first.clock - item.id.clock : 0;
    letters.push(lettersOf(item, at - skipped).slice(skipped, skipped + start + length - at));
    at += item.length - skipped;
  }
  return letters.flat();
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
  copies
    .toSorted((one, other) => one.now.client - other.now.client || one.now.clock - other.now.clock)
    .reduce<Again[]>((runs, { now, was }) => {
      const last = runs.at(-1);
      if (last !== undefined && isNext(last, { now, was })) last.length += 1;
      else runs.push({ by: now.client, copy: now.clock, length: 1, client: was.client, clock: was.clock });
      return runs;
    }, []);

const entryOf = (yjs: Y.Doc, { by, copy, length, client, clock }: Again): YjsWrite =>
  entryWritten(againOf(yjs), [keyOf(Y.createID(by, copy)), `${String(length)}.${String(client)}.${String(clock)}`]);

/** The first letter, atom or marker that a document has written since a clock of its own. */
const firstSince = (yjs: Y.Doc, clock: number): Y.ID => {
  let item = Y.getItem(yjs.store, Y.createID(yjs.clientID, clock));
  while (item instanceof Y.Item && !item.countable) item = Y.getItem(yjs.store, Y.createID(yjs.clientID, item.id.clock + item.length));
  return item.id;
};

/** Writes letters, and says at once which they are written again for. */
export const writtenAgain = (yjs: Y.Doc, [write, { length, original }]: [() => void, { length: number; original: Y.ID }]): void => {
  const since = Y.getState(yjs.store, yjs.clientID);
  write();
  entryOf(yjs, { by: yjs.clientID, copy: firstSince(yjs, since).clock, length, client: original.client, clock: original.clock }).act();
};

/** What says of letters written again in place of which they are. What is said of a letter stays said. */
export const sayAgain = (yjs: Y.Doc, copies: readonly Rewritten[]): YjsWrite[] => {
  const isSaid = isWithin(entriesIn(yjs).map(runOfNew));
  const unsaid = copies.filter(({ now, was }) => !isSaid(now) && !isSame(now, was));
  return runsOf(unsaid).map((again) => entryOf(yjs, again));
};
