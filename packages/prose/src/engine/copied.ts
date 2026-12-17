import type { LiveBrought, LiveDocument } from "@agentpages/protocol";
import * as Y from "yjs";
import { type Again, entriesIn, idsOf, keyOf, letterOf, lettersIn, saidBy, yjsOf } from "../model/again.js";
import { byKey } from "../model/ranges.js";
import { rootsOf } from "../model/roots.js";
import { suggestedIn, takenOver, type Unproven } from "./reproposed.js";
import type { MergeEffect } from "./touched.js";
import { HALF } from "./writers.js";

/** A letter that stands in a text, what it reads, and the one that an update says it is a copy of. */
interface Copied {
  letter: string;
  was: Y.ID;
}

/** What says what a letter reads, or null where it does not know. */
type Reader = (id: Y.ID) => string | null;

const MARKER = "marker";

/** What a letter, an atom or a marker reads that a struct holds. */
const readOf = (struct: Y.Item | Y.GC | Y.Skip | undefined, { clock }: Y.ID): string | null => {
  if (!(struct instanceof Y.Item) || struct.content instanceof Y.ContentDeleted) return null;
  if (struct.content instanceof Y.ContentType) return MARKER;
  const letter = letterOf(struct.content, clock - struct.id.clock);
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
    copied.push(ids.flatMap((id) => [readOf(item, id)].filter((letter) => letter !== null).map((letter) => ({ letter, was: Y.createID(client, clock + id.clock - copy) }))));
    at = item.id.clock + item.length;
  }
  return copied.flat();
};

/** Reads what a document has, gone or not, until Yjs forgets it. */
const heldIn =
  (yjs: Y.Doc): Reader =>
  (id) =>
    readOf(Y.getItem(yjs.store, id), id);

/** Reads the copies of a letter that stood in a text before an update. */
const standingIn = (text: Y.Text, isNew: MergeEffect["isNew"]): Reader => {
  const rootOf = rootsOf(yjsOf(text));
  const letters = new Map(lettersIn(text, ({ content }) => !(content instanceof Y.ContentType)).filter(({ id }) => !isNew(id)).map(({ id, letter }) => [keyOf(rootOf(id)), letter]));
  return (id) => letters.get(keyOf(rootOf(id))) ?? null;
};

/** Reads what the updates that a Store keeps of a document say of some letters, or of any copy of them. */
const writtenIn = (yjs: Y.Doc, [{ parts }, asked]: [LiveDocument, readonly Y.ID[]]): Reader => {
  const rootOf = rootsOf(yjs);
  const roots = new Set(asked.map((id) => keyOf(rootOf(id))));
  const items = parts.flatMap((part) => Y.decodeUpdate(part).structs).filter((struct): struct is Y.Item => struct instanceof Y.Item && struct.countable && struct.parentSub === null);
  const letters = items.flatMap((item) => idsOf(item).map((id) => ({ id, root: keyOf(rootOf(id)) })).filter(({ root }) => roots.has(root)).map(({ id, root }) => ({ root, letter: readOf(item, id) })));
  const read = new Map(letters.filter(({ letter }) => letter !== null).map(({ root, letter }) => [root, letter]));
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
  if (unread.length === 0 || suggestedIn(yjs, [rootsIn(unread), by]).length === 0) return [];
  const [standing, written] = [standingIn(text, touched.isNew), writtenIn(yjs, [document, unread.map(({ was }) => was)])];
  const told = unread.map((copy) => ({ copy, read: standing(copy.was) ?? written(copy.was) }));
  if (told.some(({ copy: { letter }, read }) => ![null, letter].includes(read))) return null;
  const untold = rootsIn(told.filter(({ read }) => read === null).map(({ copy }) => copy));
  return takenOver(yjs, { letters: untold, markers: rootsIn(lost.filter(({ letter }) => letter === MARKER)), by });
};
