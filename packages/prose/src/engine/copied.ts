import type { LiveBrought, LiveDocument } from "@agentpages/protocol";
import * as Y from "yjs";
import { type Again, entriesIn, idsOf, keyOf, letterOf, saidBy, yjsOf } from "../model/again.js";
import { byKey } from "../model/ranges.js";
import { rootsOf } from "../model/roots.js";
import { takenOver, type Unproven } from "./reproposed.js";
import type { MergeEffect } from "./touched.js";
import { HALF } from "./writers.js";

/** A letter that stands in a text, what it reads or null for the half of one, and the one that an update says it is a copy of. */
interface Copied {
  letter: Read;
  was: Y.ID;
}

/** What says what a letter reads, or null where it does not know. */
type Reader = (id: Y.ID) => Read;

/** What every marker reads, as no letter does. */
const MARKER = Y.ContentType;

/** What a letter or an atom reads, or that it is a marker. */
type Read = string | typeof MARKER | null;

/** What an update or a document holds from a clock on, with nothing in it where that is forgotten or skipped. */
interface Struct {
  id: Y.ID;
  content?: Y.Item["content"];
}

/** What a letter, an atom or a marker reads that a struct holds. */
const readOf = ({ id, content }: Struct, { clock }: Y.ID): Read => {
  if (content instanceof Y.ContentType) return MARKER;
  const letter = letterOf(content, clock - id.clock);
  return letter === HALF ? null : letter;
};

/** Some entries as far as they count: each up to the next one of its writer. So no letter is looked at twice, however many entries name it. */
const upToNext = (yjs: Y.Doc, entries: readonly Again[]): Again[] => {
  const starts = byKey(entriesIn(yjs).toSorted((one, other) => one.copy - other.copy), ({ by }) => by);
  const ends = new Map([...starts.values()].flatMap((own) => own.map(({ by, copy }, at) => [keyOf(Y.createID(by, copy)), own[at + 1]?.copy ?? Infinity])));
  return entries.map((again) => ({ ...again, length: Math.min(again.length, (ends.get(keyOf(Y.createID(again.by, again.copy))) ?? Infinity) - again.copy) }));
};

/** The letters that stand in a text of those that an entry says are written again. */
const copiedBy = (yjs: Y.Doc, { by, copy, length, client, clock }: Again): Copied[] => {
  const copied: Copied[][] = [];
  for (let at = copy; at < copy + length; ) {
    const item = Y.getItem(yjs.store, Y.createID(by, at));
    const ids = item instanceof Y.Item && !item.deleted ? idsOf(item).filter((id) => id.clock >= copy && id.clock < copy + length) : [];
    copied.push(ids.map((id) => ({ letter: readOf(item, id), was: Y.createID(client, clock + id.clock - copy) })));
    at = item.id.clock + item.length;
  }
  return copied.flat();
};

/** Reads what a document has, gone or not, until Yjs forgets it. */
const heldIn =
  (yjs: Y.Doc): Reader =>
  (id) =>
    readOf(Y.getItem(yjs.store, id), id);

/** Reads what the updates that a Store keeps of a document say of a letter, or of any copy of it. */
const writtenIn = (yjs: Y.Doc, { parts }: LiveDocument): Reader => {
  const rootOf = rootsOf(yjs);
  const structs = parts.flatMap((part) => Y.decodeUpdate(part).structs);
  const letters = structs.flatMap((struct) => idsOf(struct).map((id) => ({ id, letter: readOf(struct, id) })));
  const read = new Map<string, Read>(letters.filter(({ letter }) => letter !== null).map(({ id, letter }) => [keyOf(rootOf(id)), letter]));
  return (id) => read.get(keyOf(rootOf(id))) ?? null;
};

interface Copying {
  document: LiveDocument;
  by: LiveBrought["by"];
  touched: MergeEffect;
}

/**
 * The copies that an update brings of letters that others suggest, where nothing tells any more what those read, or
 * null when a copy reads otherwise than its letter. A marker is a copy by what the update says alone.
 */
export const unprovenIn = (text: Y.Text, { document, by, touched }: Copying): Unproven[] | null => {
  const yjs = yjsOf(text);
  const said = touched.brought.filter(({ deleted }) => !deleted).flatMap((item) => saidBy(yjs, item).flat());
  const copies = upToNext(yjs, said).flatMap((again) => copiedBy(yjs, again));
  const held = heldIn(yjs);
  if (copies.some(({ letter, was }) => ![null, letter].includes(held(was)))) return null;
  const [lost, rootOf] = [copies.filter(({ was }) => held(was) === null), rootsOf(yjs)];
  const unread = lost.filter(({ letter }) => letter !== MARKER);
  const rootsIn = (some: readonly Copied[]): Y.ID[] => some.map(({ was }) => rootOf(was));
  if (unread.length === 0) return [];
  const written = writtenIn(yjs, document);
  const told = unread.map((copy) => ({ copy, read: written(copy.was) }));
  if (told.some(({ copy: { letter }, read }) => ![null, letter].includes(read))) return null;
  const untold = rootsIn(told.filter(({ read }) => read === null).map(({ copy }) => copy));
  return takenOver(yjs, { letters: untold, markers: rootsIn(lost.filter(({ letter }) => letter === MARKER)), by });
};
