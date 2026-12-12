import type { LiveVerdict } from "@agentpages/protocol";
import * as Y from "yjs";
import { STORES } from "./digest.js";
import { type Again, againIn, againOf } from "../model/again.js";
import { checkAtom, marksIn, nodeOf } from "../model/flat.js";
import { checkLook, checkRoots, isComplete, lookOf, textOf } from "./fold.js";
import { checkEntries } from "../model/roots.js";
import { spanIn, spansOf } from "../model/spans.js";
import { isOutOfPlace } from "./order.js";
import { tooLargeIn } from "./large.js";

/**
 * The highest clock an update may reach. A clock counts what one editor ever wrote into a document, and an editor that
 * types ten letters a second for a year reaches 2^29: this leaves room eight times over, and keeps every sum of a clock
 * and a length a safe integer.
 */
const MOST_CLOCK = 2 ** 32;

type Struct = Y.Item | Y.GC | Y.Skip;

const CONTENTS = [Y.ContentString, Y.ContentEmbed, Y.ContentFormat, Y.ContentAny, Y.ContentDeleted];

const isKnown = ({ content }: Y.Item): boolean => CONTENTS.some((kind) => content instanceof kind) || (content instanceof Y.ContentType && content.type instanceof Y.Map);

const endOf = ({ id, length }: Struct): number => id.clock + length;

/** Whether a struct is one of a Store, beyond 2^32 where no editor's client is, and new to the document. */
const isTheStores = (yjs: Y.Doc, struct: Struct): boolean => struct.id.client >= STORES && endOf(struct) > Y.getState(yjs.store, struct.id.client);

const structFault =
  (yjs: Y.Doc) =>
  (struct: Struct): string | undefined => {
    if (isTheStores(yjs, struct)) return "It writes as a Store, which no editor does.";
    if (endOf(struct) > MOST_CLOCK) return "It has a clock beyond 2^32, which no editor reaches.";
    return struct instanceof Y.Item && !isKnown(struct) ? "The update is not one of a document: it holds content that a document has not." : undefined;
  };

const isFar = ({ clock, len }: { clock: number; len: number }): boolean => clock + len > MOST_CLOCK;

/** What is wrong with an update before it is merged: a struct of the Store, a clock no editor reaches, or what a document never holds. */
const unfitIn = (yjs: Y.Doc, update: Uint8Array): string | undefined => {
  const { structs, ds } = Y.decodeUpdate(update);
  const far = [...ds.clients.values()].some((ranges) => ranges.some(isFar));
  return far ? "It deletes at a clock beyond 2^32, which no editor reaches." : structs.map(structFault(yjs)).find((fault) => fault !== undefined);
};

/** The structs a transaction brought, and those that they were merged into. */
export const broughtBy = ({ doc, beforeState, afterState }: Y.Transaction): Struct[] =>
  [...afterState]
    .filter(([client, end]) => end > (beforeState.get(client) ?? 0))
    .flatMap(([client]) => {
      const structs = doc.store.clients.get(client) ?? [];
      return structs.slice(Y.findIndexSS(structs, beforeState.get(client) ?? 0));
    });

const isMarker = (text: Y.Text, type: unknown): type is Y.Map<unknown> => type instanceof Y.Map && type.parent === text;

/** Whether an item is where a document holds what it is: letters, marks and markers in the text, and the rest in a marker, in the look, among the spans or among what is written again. */
const isPlaced = (yjs: Y.Doc, { parent, parentSub, content }: Y.Item): boolean => {
  const text = textOf(yjs);
  if (parent === text) return parentSub === null && !(content instanceof Y.ContentAny);
  return (isMarker(text, parent) || [againOf(yjs), spansOf(yjs), lookOf(yjs)].some((root) => root === parent)) && parentSub !== null && content instanceof Y.ContentAny;
};

/** The items that a transaction brought and that are there. */
const liveBy = (transaction: Y.Transaction): Y.Item[] => broughtBy(transaction).filter((struct): struct is Y.Item => struct instanceof Y.Item && !struct.deleted);

/** Whether a transaction brought anything that stays where a document has no place for it. */
const isMisplacedBy = (transaction: Y.Transaction): boolean => !liveBy(transaction).every((item) => isPlaced(transaction.doc, item));

/** Reads the marks that a format sets. One that ends a mark sets none. */
const marksOf = ({ key, value }: Y.ContentFormat): void => {
  const set: unknown = value;
  if (set !== null) marksIn({ [key]: set });
};

/** Whether the document has some letters of a client, gone or not. */
const isHeld = (yjs: Y.Doc, [client, end]: [number, number]): boolean => end <= Y.getState(yjs.store, client);

/** Whether an entry says of letters of its own writer, which the document has, that they are other letters that it has. */
const isSound = (yjs: Y.Doc, [{ id }, { by, copy, length, client, clock }]: [Y.Item, Again]): boolean =>
  by === id.client && !(client === by && clock < copy + length && copy < clock + length) && isHeld(yjs, [by, copy + length]) && isHeld(yjs, [client, clock + length]);

/** Whether an item that a transaction brought is an entry of what is written again that its writer may not write. */
const isUnsound =
  (yjs: Y.Doc) =>
  (item: Y.Item): boolean => {
    if (item.parent !== againOf(yjs)) return false;
    const again = againIn(item.parentSub, againOf(yjs).get(String(item.parentSub)));
    return again === null || !isSound(yjs, [item, again]);
  };

/** Reads the entries of what is written again that a transaction brought to the first letters. Letters in place of each other are an error. */
const followAgain = (transaction: Y.Transaction): void => {
  const again = againOf(transaction.doc);
  checkEntries(transaction.doc, liveBy(transaction).flatMap(({ parent, parentSub }) => (parent === again ? againIn(parentSub, again.get(String(parentSub))) ?? [] : [])));
};

/** Whether an item that a transaction brought is a span of letters that the document has never had. One that is no span is an error. */
const isOfNone =
  (yjs: Y.Doc) =>
  ({ parent, parentSub }: Y.Item): boolean =>
    parent === spansOf(yjs) && !spanIn(spansOf(yjs).get(String(parentSub))).runs.every(({ client, to }) => isHeld(yjs, [client, to]));

/** The marker that an item is, or is an attribute of. */
const markerOf = ({ parent, content }: Y.Item): unknown => (content instanceof Y.ContentType ? content.type : parent);

/** Reads every marker, every atom, every mark and the look that a transaction brought, which is all it can leave unreadable. It changes nothing. */
const readTouched = (transaction: Y.Transaction): void => {
  checkRoots(transaction.doc);
  const text = textOf(transaction.doc);
  const brought = liveBy(transaction);
  for (const { content } of brought) {
    if (content instanceof Y.ContentFormat) marksOf(content);
    if (content instanceof Y.ContentEmbed) checkAtom(content.embed);
  }
  const markers = new Set(brought.map(markerOf).filter((marker) => isMarker(text, marker)));
  for (const marker of markers) nodeOf({ marker, ops: [], start: 0 });
  if (brought.some(({ parent }) => parent === lookOf(transaction.doc))) checkLook(transaction.doc);
};

/** The items a transaction brought into the text. */
const listedBy = (transaction: Y.Transaction): Y.Item[] =>
  broughtBy(transaction).filter((struct): struct is Y.Item => struct instanceof Y.Item && struct.parentSub === null && struct.parent !== null);

/** The items a transaction removes. They are known only before it ends, when Yjs forgets what it removed. */
const removedBy = (transaction: Y.Transaction): Y.Item[] => {
  const removed: Y.Item[] = [];
  Y.iterateDeletedStructs(transaction, transaction.deleteSet, (struct) => {
    if (struct instanceof Y.Item) removed.push(struct);
  });
  return removed;
};

/** Whether a transaction brought a marker. */
const marks = (transaction: Y.Transaction): boolean => liveBy(transaction).some(({ content }) => content instanceof Y.ContentType);

/** What merging an update did. */
export interface Merged {
  transaction: Y.Transaction;
  /** Whether it removed a marker. */
  unmarks: boolean;
  /** Whether it changed or removed what is said of letters written again, which stays as it was said. */
  unsays: boolean;
}

/** Whether a merge brought letters that say which letters they are written again of. */
export const bringsAgain = ({ transaction }: Merged): boolean =>
  broughtBy(transaction).some((struct) => struct instanceof Y.Item && struct.parent === againOf(transaction.doc));

export const malformed = (message: string): LiveVerdict<never> => ({ ok: false, refusal: { error: "InvalidParams", message } });

/** What an update did that no update of a document does. */
const wrongIn = ({ transaction, unsays }: Merged): string | undefined => {
  const { doc } = transaction;
  if (!isComplete(doc)) return "builds on one that the document does not hold.";
  if (isOutOfPlace(transaction, listedBy(transaction))) return "is not one of a document: it puts letters or blocks where they say they were not.";
  if (isMisplacedBy(transaction)) return "is not one of a document: it puts something where a document has no place for it.";
  if (unsays || liveBy(transaction).some(isUnsound(doc))) return "is not one of a document: it says what it may not of letters written again.";
  if (liveBy(transaction).some(isOfNone(doc))) return "is not one of a document: it marks letters that the document does not have.";
  return marks(transaction) ? tooLargeIn(textOf(doc)) : undefined;
};

/** What came of an update, or why it cannot be merged. */
export const arrived = (yjs: Y.Doc, update: Uint8Array): LiveVerdict<Merged> => {
  try {
    const unfit = unfitIn(yjs, update);
    if (unfit !== undefined) return malformed(unfit);
    const merged = yjs.transact((transaction) => {
      Y.applyUpdate(yjs, update);
      const removed = removedBy(transaction);
      return { transaction, unmarks: removed.some(({ content }) => content instanceof Y.ContentType), unsays: removed.some(({ parent }) => parent === againOf(yjs)) };
    });
    const { transaction } = merged;
    const wrong = wrongIn(merged);
    if (wrong !== undefined) return malformed(`The update ${wrong}`);
    followAgain(transaction);
    readTouched(transaction);
    return { ok: true, value: merged };
  } catch (error) {
    return malformed(`The update is not one of a document: ${String(error)}`);
  }
};

