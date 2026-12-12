import * as Y from "yjs";
import { idOfType } from "./items.js";

/** The items of a list, deleted ones too, in their order, and the place of each. */
interface List {
  items: Y.Item[];
  places: Map<Y.Item, number>;
}

/** Some letters or blocks of one client, by their clocks from `from` up to `to`. */
interface Span {
  client: number;
  from: number;
  to: number;
}

const listOf = (one: Y.Item): List => {
  let first = one;
  while (first.left !== null) first = first.left;
  const items: Y.Item[] = [];
  for (let item: Y.Item | null = first; item !== null; item = item.right) items.push(item);
  return { items, places: new Map(items.map((item, at) => [item, at])) };
};

const itemAt = (doc: Y.Doc, id: Y.ID | null): Y.Item | undefined => {
  const found = id === null ? undefined : Y.getItem(doc.store, id);
  return found instanceof Y.Item ? found : undefined;
};

/** The place of a letter or block in its list, by its item and how far into it, or -1 for none of the list. */
const placeOf = ({ places }: List, [doc, id]: [Y.Doc, Y.ID | null]): number => {
  const found = itemAt(doc, id);
  const at = found === undefined ? undefined : places.get(found);
  return at === undefined || id === null || found === undefined ? -1 : at + (id.clock - found.id.clock) / found.length;
};

/** Whether an item of a list stands after the item it names on its left and before the one it names on its right. */
const isInOrder = ({ doc, beforeState }: Y.Transaction, [list, item]: [List, Y.Item]): boolean => {
  const at = placeOf(list, [doc, Y.createID(item.id.client, Math.max(item.id.clock, beforeState.get(item.id.client) ?? 0))]);
  const [left, right] = [placeOf(list, [doc, item.origin]), placeOf(list, [doc, item.rightOrigin])];
  return (item.origin === null || (left !== -1 && left < at)) && (item.rightOrigin === null || right > at);
};

/** What lies between the items that an item names on its left and on its right, the item aside. */
const spansBetween = ({ doc }: Y.Transaction, [{ items, places }, item]: [List, Y.Item]): Span[] => {
  const [left, right] = [itemAt(doc, item.origin), itemAt(doc, item.rightOrigin)];
  const first = left === undefined ? 0 : (places.get(left) ?? 0);
  const last = right === undefined ? items.length - 1 : (places.get(right) ?? -1);
  return items
    .slice(first, last + 1)
    .filter((each) => each !== item)
    .map((each) => ({
      client: each.id.client,
      from: each === left && item.origin !== null ? item.origin.clock + 1 : each.id.clock,
      to: each === right && item.rightOrigin !== null ? item.rightOrigin.clock : each.id.clock + each.length,
    }))
    .filter(({ from, to }) => from < to);
};

const idsIn = (ids: readonly (Y.ID | null)[]): Y.ID[] => ids.filter((id) => id !== null);

/** The last ids that the maker of an item had of some clients: those it names, and those that they name. */
const knownBy = (doc: Y.Doc, item: Y.Item): Y.ID[] => {
  const named = idsIn([item.origin, item.rightOrigin]);
  const further = named.flatMap((id) => {
    const found = itemAt(doc, id);
    return found === undefined ? [] : idsIn([found.origin, found.rightOrigin]);
  });
  return [...named, ...further];
};

/** Whether the maker of an item had what a span of another client holds. What it wrote itself, as an undo does, is aside. */
const wasKnown = ({ doc }: Y.Transaction, item: Y.Item): ((span: Span) => boolean) => {
  const known = knownBy(doc, item);
  return ({ client, from }) => client !== item.id.client && known.some((id) => id.client === client && from <= id.clock);
};

/** Whether a type was made by a transaction, so that only what the same update holds can be in it. */
const isNewIn = ({ beforeState }: Y.Transaction, type: unknown): boolean => {
  const made = type instanceof Y.XmlElement || type instanceof Y.XmlText ? idOfType(type) : null;
  return made !== null && made.clock >= (beforeState.get(made.client) ?? 0);
};

/**
 * Whether an item stands where Yjs puts it on every replica: in a list that its own update made, where nothing else can
 * be when Yjs places it, or between the items it names with nothing between them that its maker had.
 */
const isPlaced = (transaction: Y.Transaction, lists: Map<unknown, List>) => (item: Y.Item): boolean => {
  if (isNewIn(transaction, item.parent)) return true;
  const list = lists.get(item.parent) ?? listOf(item);
  lists.set(item.parent, list);
  return isInOrder(transaction, [list, item]) && !spansBetween(transaction, [list, item]).some(wasKnown(transaction, item));
};

/** Whether some items that a transaction brought into lists do not stand where Yjs puts them on every replica, in time linear in the lists. */
export const isOutOfPlace = (transaction: Y.Transaction, items: readonly Y.Item[]): boolean => !items.every(isPlaced(transaction, new Map()));
