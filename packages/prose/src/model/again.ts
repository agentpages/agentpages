import * as Y from "yjs";
import { isWithin } from "./ranges.js";
import { type ChipName, CHIPS } from "./schema.js";
import { AGAIN } from "./names.js";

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

/** Every entry of a document. */
export const entriesIn = (yjs: Y.Doc): Again[] => [...againOf(yjs).entries()].flatMap(([key, value]) => againIn(key, value) ?? []);

/** An id of a letter as text. */
export const keyOf = ({ client, clock }: Y.ID): string => `${String(client)}.${String(clock)}`;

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

const isChipEmbed = (embed: object): embed is { kind: ChipName } => "kind" in embed && CHIPS.some((chip) => chip === embed.kind);

/** What a letter reads, or an atom says. A chip says only its kind: it stays the same whatever it points to now. A marker says nothing: it is the same block whatever kind it has now. */
export const letterOf = (content: Y.Item["content"], offset: number): string => {
  if (content instanceof Y.ContentString) return content.str.charAt(offset);
  return content instanceof Y.ContentEmbed ? JSON.stringify(isChipEmbed(content.embed) ? content.embed.kind : content.embed) : "";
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

/** Says of letters written again in place of which they are. What is said of a letter stays said. */
export const sayAgain = (yjs: Y.Doc, copies: readonly Rewritten[]): void => {
  const isSaid = isWithin(entriesIn(yjs).map(({ by, copy, length }) => ({ client: by, from: copy, to: copy + length })));
  const unsaid = copies.filter(({ now, was }) => !isSaid(now) && !isSame(now, was));
  for (const { by, copy, length, client, clock } of runsOf(unsaid)) againOf(yjs).set(keyOf(Y.createID(by, copy)), `${String(length)}.${String(client)}.${String(clock)}`);
};
