import type { LiveVerdict } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { STORES } from "./digest.js";
import { blockIn, Unreadable } from "./blocks.js";
import { blockAround, checkBlock, checkLook, fragmentOf, isComplete, lookOf } from "./fold.js";
import { FRAGMENT, LOOK } from "../model/names.js";
import { type Merged, merged } from "./lost.js";
import { tablesBefore } from "./touched.js";

/**
 * The highest clock an update may reach. A clock counts what one editor ever wrote into a document, and an editor that
 * types ten letters a second for a year reaches 2^29: this leaves room eight times over, and keeps every sum of a clock
 * and a length a safe integer.
 */
const MOST_CLOCK = 2 ** 32;

type Struct = Y.Item | Y.GC | Y.Skip;

type Content = Y.Item["content"];

const CONTENTS = [Y.ContentString, Y.ContentFormat, Y.ContentAny, Y.ContentDeleted];

const isElementOrText = (type: unknown): boolean => type instanceof Y.XmlElement || type instanceof Y.XmlText;

const isKnown = ({ content }: Y.Item): boolean =>
  CONTENTS.some((kind) => content instanceof kind) || (content instanceof Y.ContentType && isElementOrText(content.type));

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

/** Whether a type is an element of the document: a block, or a row, a cell or a text in a table. */
const isElementIn = (fragment: Y.XmlFragment, type: unknown): type is Y.XmlElement => type instanceof Y.XmlElement && blockAround(fragment, type) !== undefined;

const holds = (content: Content, kind: typeof Y.XmlElement | typeof Y.XmlText): boolean => content instanceof Y.ContentType && content.type instanceof kind;

/** Whether content is what an element holds: an attribute, or a text or an element in it, which reading it then checks. */
const isInElement = (content: Content, parentSub: string | null): boolean =>
  parentSub === null ? holds(content, Y.XmlText) || holds(content, Y.XmlElement) : content instanceof Y.ContentAny;

const isLetters = (content: Content): boolean => content instanceof Y.ContentString || content instanceof Y.ContentFormat;

const isInText = (fragment: Y.XmlFragment, { parent, parentSub, content }: Y.Item): boolean =>
  parent instanceof Y.XmlText && isElementIn(fragment, parent.parent) && parentSub === null && isLetters(content);

/** Whether an item is where a document holds what it is: a block in the fragment, an attribute or what an element holds, letters or marks in a text. */
const isPlaced = ({ fragment, look }: { fragment: Y.XmlFragment; look: ReturnType<typeof lookOf> }, item: Y.Item): boolean => {
  const { parent, parentSub, content } = item;
  if (parent === look) return parentSub !== null && content instanceof Y.ContentAny;
  if (parent === fragment) return parentSub === null && holds(content, Y.XmlElement);
  return isElementIn(fragment, parent) ? isInElement(content, parentSub) : isInText(fragment, item);
};

/** Whether a transaction brought anything that stays where a document has no place for it. */
const isMisplacedBy = (transaction: Y.Transaction): boolean => {
  const fragment = fragmentOf(transaction.doc);
  return broughtBy(transaction).some((struct) => struct instanceof Y.Item && !struct.deleted && !isPlaced({ fragment, look: lookOf(transaction.doc) }, struct));
};

/** The block that an item is in, or is, or the look that it is part of. */
const blockOf = (fragment: Y.XmlFragment, { parent, content }: Y.Item): unknown => {
  if (parent === fragment) return content instanceof Y.ContentType ? content.type : undefined;
  return blockAround(fragment, parent) ?? parent;
};

/** Reads every block and the look that a transaction brought something into, which is all it can leave unreadable. It changes nothing. */
const readTouched = (transaction: Y.Transaction): void => {
  const fragment = fragmentOf(transaction.doc);
  const stray = [...transaction.doc.share.keys()].find((root) => root !== FRAGMENT && root !== LOOK);
  if (stray !== undefined) throw new Unreadable(`A document has no root ${stray}.`);
  const touched = new Set(broughtBy(transaction).flatMap((struct) => (struct instanceof Y.Item && !struct.deleted ? [blockOf(fragment, struct)] : [])));
  for (const block of touched) if (isElementIn(fragment, block)) checkBlock(blockIn(block));
  if (touched.has(lookOf(transaction.doc))) checkLook(transaction.doc);
};

/** The place of each item of the list that an item is in, deleted ones too. */
const placesIn = (one: Y.Item): Map<Y.Item, number> => {
  let first = one;
  while (first.left !== null) first = first.left;
  const places = new Map<Y.Item, number>();
  for (let item: Y.Item | null = first; item !== null; item = item.right) places.set(item, places.size);
  return places;
};

/** The place of a letter or block in its list, by its item and how far into it, or -1 for none of the list. */
const placeOf = (places: ReadonlyMap<Y.Item, number>, [doc, id]: [Y.Doc, Y.ID | null]): number => {
  const found = id === null ? undefined : Y.getItem(doc.store, id);
  const at = found instanceof Y.Item ? places.get(found) : undefined;
  return at === undefined || id === null || !(found instanceof Y.Item) ? -1 : at + (id.clock - found.id.clock) / found.length;
};

/**
 * Whether an item of a list stands between the items it says were on its left and on its right when it was made. Yjs
 * folds the same items in another order to another document when one says otherwise, and the log and the state of a
 * document would then differ.
 */
const isBetween = ({ doc, beforeState }: Y.Transaction, lists: Map<unknown, Map<Y.Item, number>>) => (item: Y.Item): boolean => {
  const places = lists.get(item.parent) ?? placesIn(item);
  lists.set(item.parent, places);
  const at = placeOf(places, [doc, Y.createID(item.id.client, Math.max(item.id.clock, beforeState.get(item.id.client) ?? 0))]);
  const [left, right] = [placeOf(places, [doc, item.origin]), placeOf(places, [doc, item.rightOrigin])];
  return (item.origin === null || (left !== -1 && left < at)) && (item.rightOrigin === null || right > at);
};

/** Whether an update brought an item that does not stand where it says it was made, in time linear in the lists it touched. */
const isOutOfPlace = (transaction: Y.Transaction): boolean => {
  const items = broughtBy(transaction).filter((struct): struct is Y.Item => struct instanceof Y.Item && struct.parentSub === null && struct.parent !== null);
  return !items.every(isBetween(transaction, new Map()));
};

export const malformed = (message: string): LiveVerdict<never> => ({ ok: false, refusal: { error: "InvalidParams", message } });

/** What merging an update did, and the tables it changed as they were before it. */
interface Arrived extends Merged {
  before: Node[];
}

/** What came of an update, or why it cannot be merged. */
export const arrived = (yjs: Y.Doc, update: Uint8Array): LiveVerdict<Arrived> => {
  try {
    const unfit = unfitIn(yjs, update);
    if (unfit !== undefined) return malformed(unfit);
    const before = tablesBefore(yjs, update);
    const { lost, transaction } = merged(yjs, update);
    if (!isComplete(yjs)) return malformed("The update builds on one that the document does not hold.");
    if (isOutOfPlace(transaction)) return malformed("The update is not one of a document: it puts letters or blocks where they say they were not.");
    if (isMisplacedBy(transaction)) return malformed("The update is not one of a document: it puts something where a document has no place for it.");
    readTouched(transaction);
    return { ok: true, value: { lost, transaction, before } };
  } catch (error) {
    return malformed(`The update is not one of a document: ${String(error)}`);
  }
};

