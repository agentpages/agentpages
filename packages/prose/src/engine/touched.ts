import * as Y from "yjs";
import { textOf } from "./fold.js";

/** What a transaction did to a document, known until it ends: then Yjs forgets what it removed, and joins what it brought to what was there. */
export interface MergeEffect {
  /** What it brought, in the order of its writers, gone again or not. */
  brought: Y.Item[];
  /** What it removed of what was there. */
  removed: Y.Item[];
  /** The markers that it brought, or whose attributes it brought or removed, and that are there. */
  markers: Set<Y.Map<unknown>>;
  /** Whether it brought a letter, an atom or a marker, by its id. */
  isNew: (id: Y.ID) => boolean;
}

/** Where the first struct of a client that a transaction brought is among all of that client. */
const firstOf = ({ beforeState, doc }: Y.Transaction, [client, structs]: [number, (Y.Item | Y.GC)[]]): number => {
  const clock = beforeState.get(client) ?? 0;
  return clock < Y.getState(doc.store, client) ? Y.findIndexSS(structs, clock) : structs.length;
};

const isItem = (struct: unknown): struct is Y.Item => struct instanceof Y.Item;

const broughtBy = (transaction: Y.Transaction): Y.Item[] =>
  [...transaction.doc.store.clients].flatMap(([client, structs]) => structs.slice(firstOf(transaction, [client, structs])).filter(isItem));

const removedBy = (transaction: Y.Transaction): Y.Item[] => {
  const removed = new Set<Y.Item>();
  Y.iterateDeletedStructs(transaction, transaction.deleteSet, (struct) => {
    if (isItem(struct) && struct.id.clock < (transaction.beforeState.get(struct.id.client) ?? 0)) removed.add(struct);
  });
  return [...removed];
};

/** The marker that an item is, or is an attribute of, if any. */
const markerOf = (text: Y.Text, { parent, content }: Y.Item): Y.Map<unknown>[] => {
  const type = content instanceof Y.ContentType ? content.type : parent;
  return type instanceof Y.Map && type.parent === text ? [type] : [];
};

/** The markers that some items are, or are attributes of, but for those that went. What Yjs brings to a marker that was gone is gone too. */
const markersOf = (text: Y.Text, { brought, removed }: Pick<MergeEffect, "brought" | "removed">): Set<Y.Map<unknown>> => {
  const gone = new Set(removed.map(({ content }) => (content instanceof Y.ContentType ? content.type : null)));
  const touched = [...brought.filter(({ deleted }) => !deleted), ...removed];
  return new Set(touched.flatMap((item) => markerOf(text, item)).filter((marker) => !gone.has(marker)));
};

export const touchedBy = (transaction: Y.Transaction): MergeEffect => {
  const items = { brought: broughtBy(transaction), removed: removedBy(transaction) };
  return { ...items, markers: markersOf(textOf(transaction.doc), items), isNew: ({ client, clock }) => clock >= (transaction.beforeState.get(client) ?? 0) };
};
