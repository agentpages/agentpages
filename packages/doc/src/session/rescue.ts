import { carriedOf, letterIds, lettersShown, originsOf, splitOf } from "@agentpages/prose";
import * as Y from "yjs";

type Place = Y.Item["parent"];

const isElement = (type: unknown): type is Y.XmlElement => type instanceof Y.XmlElement;

/** What some written letters are in: a block of the document, and the cell of it when it is a table. */
interface Unit {
  block: Y.XmlElement;
  cell?: Y.XmlElement;
}

const isCell = (place: unknown): place is Y.XmlElement => isElement(place) && place.nodeName === "cell";

const unitAround = (body: Y.XmlFragment, { place, cell }: { place: Place; cell?: Y.XmlElement }): Unit | undefined => {
  if (!(place instanceof Y.AbstractType) || place.parent === null) return undefined;
  if (place.parent === body && isElement(place)) return cell === undefined ? { block: place } : { block: place, cell };
  const inner = isCell(place) ? place : cell;
  return unitAround(body, { place: place.parent, ...(inner === undefined ? {} : { cell: inner }) });
};

/** What is left of what an update wrote: the items of `doc` at its clocks. */
const itemsOf = (doc: Y.Doc, update: Uint8Array): Y.Item[] =>
  Y.decodeUpdate(update).structs.flatMap(({ id, length }) => {
    const items: Y.Item[] = [];
    for (let { clock } = id; clock < id.clock + length; ) {
      const item = Y.getItem(doc.store, Y.createID(id.client, clock));
      if (item instanceof Y.Item && !item.deleted) items.push(item);
      clock = item.id.clock + item.length;
    }
    return items;
  });

/** What holds what some updates wrote, each once, in the order of the document. */
const unitsWith = (body: Y.XmlFragment, updates: readonly Uint8Array[]): Unit[] => {
  const { doc } = body;
  if (doc === null) return [];
  const units = updates.flatMap((update) => itemsOf(doc, update)).flatMap(({ parent }) => {
    const unit = unitAround(body, { place: parent });
    return unit === undefined ? [] : [unit];
  });
  const blocks = body.toArray();
  const once = new Map(units.map((unit) => [unit.cell ?? unit.block, unit]));
  return [...once.values()].toSorted((one, other) => blocks.indexOf(one.block) - blocks.indexOf(other.block));
};

const idOf = (element: unknown): string | undefined => (isElement(element) ? element.getAttribute("id") : undefined);

const withId = (parent: Y.XmlFragment, id: string | undefined): number => (id === undefined ? -1 : parent.toArray().findIndex((child) => idOf(child) === id));

/** Puts a copy of an element in the place of another. */
const swapped = (parent: Y.XmlFragment, { at, element }: { at: number; element: Y.XmlElement }): void => {
  parent.delete(at, 1);
  parent.insert(at, [element.clone()]);
};

/** The place of a cell in a table of another copy of the document: its row by id, and in it the cell of its column. */
const cellIn = (table: Y.XmlElement, cell: Y.XmlElement): { row: Y.XmlElement; at: number } | undefined => {
  const row = table.toArray().filter(isElement).find((one) => idOf(one) === idOf(cell.parent));
  const at = row === undefined ? -1 : row.toArray().findIndex((one) => isElement(one) && one.getAttribute("column") === cell.getAttribute("column"));
  return row === undefined || at === -1 ? undefined : { row, at };
};

/** Says in its `split` that the letters of a copy came from those of the element it copies, so that the Store leaves them once. */
const saysWhence = (copy: Y.XmlElement, element: Y.XmlElement): void => {
  const letters = lettersShown(element);
  if (letters.length === 0) copy.removeAttribute("split");
  else copy.setAttribute("split", splitOf(carriedOf(originsOf(element, [letters, element.getAttribute("split")]), letterIds(lettersShown(copy)))));
};

/** Puts a block back after itself if it is there, or else after the nearest block before it that is. A copy beside the block it was gets an id of its own. */
const putAfter = (to: Y.XmlFragment, { blocks, block, isCopy }: { blocks: readonly unknown[]; block: Y.XmlElement; isCopy: boolean }): void => {
  const nearest = blocks.slice(0, blocks.indexOf(block) + 1).map(idOf).findLast((id) => withId(to, id) !== -1);
  const copy = block.clone();
  to.insert(withId(to, nearest) + 1, [copy]);
  if (isCopy) copy.removeAttribute("id");
  saysWhence(copy, block);
};

/** The block or the cell in `to` that a unit takes the place of, if it has one. */
const placeOf = (to: Y.XmlFragment, { block, cell }: Unit): { parent: Y.XmlFragment; at: number; element: Y.XmlElement } | undefined => {
  const at = withId(to, idOf(block));
  const there = to.get(at);
  if (cell === undefined) return at === -1 ? undefined : { parent: to, at, element: block };
  const place = isElement(there) ? cellIn(there, cell) : undefined;
  return place === undefined ? undefined : { parent: place.row, at: place.at, element: cell };
};

/** Puts the texts of a cell after its table, as blocks of their own. */
const textsAfter = (to: Y.XmlFragment, { at, cell }: { at: number; cell: Y.XmlElement }): void => {
  const texts = cell.toArray().filter(isElement).map((text) => text.clone());
  to.insert(at + 1, texts);
  for (const text of texts) text.removeAttribute("id");
};

const wordsOf = (element: unknown): string => (element instanceof Y.AbstractType ? String(element.toJSON()).replaceAll(/<[^>]*>/gu, "") : "");

/** Whether every letter of one text is in another, in its order. */
const isWithin = (some: string, all: string): boolean => {
  let at = 0;
  for (const letter of all) if (some[at] === letter) at += 1;
  return at === some.length;
};

/**
 * Puts back what a unit holds. In place of the same block or cell, when `to` has it and has nothing in it that the
 * person's has not; or else beside it, so that what someone else wrote stays too: the texts of a cell after its table.
 */
const putBack = (to: Y.XmlFragment, { blocks, unit }: { blocks: readonly unknown[]; unit: Unit }): void => {
  const place = placeOf(to, unit);
  const isKept = place !== undefined && isWithin(wordsOf(place.parent.get(place.at)), wordsOf(place.element));
  const table = withId(to, idOf(unit.block));
  if (place !== undefined && isKept) swapped(place.parent, place);
  else if (unit.cell !== undefined && table !== -1) textsAfter(to, { at: table, cell: unit.cell });
  else putAfter(to, { blocks, block: unit.block, isCopy: table !== -1 });
};

/**
 * Copies into `to` what of `from` holds what some updates wrote. It is for updates that cannot be merged: the document
 * they were made in is no longer the Store's. A block, or a cell of a table, takes the place of the same one when that
 * loses nothing, so that nothing is there twice.
 */
export const rescue = (to: Y.XmlFragment, { from, updates }: { from: Y.XmlFragment; updates: readonly Uint8Array[] }): void => {
  const blocks = from.toArray();
  for (const unit of unitsWith(from, updates)) putBack(to, { blocks, unit });
};
