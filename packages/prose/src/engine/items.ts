import * as Y from "yjs";
import { type Carried, carriedBy, type LetterId } from "../model/split.js";

/** The id of the item that holds a type that is not a root, which is who made it and when. */
export const idOfType = (type: Y.XmlElement | Y.XmlText): Y.ID | null => Y.createRelativePositionFromTypeIndex(type, 0, -1).type;

/** The items of a text that it shows, and the ones it does not between them, in their order. */
export const itemsShown = (text: Y.XmlText): Y.Item[] => {
  const id = Y.createRelativePositionFromTypeIndex(text, 0).item;
  const items: Y.Item[] = [];
  for (let item = id === null || text.doc === null ? null : Y.getItem(text.doc.store, id); item instanceof Y.Item; item = item.right) items.push(item);
  return items;
};

/** The id of each letter of some items. */
export const letterIds = (items: readonly Y.Item[]): LetterId[] =>
  items.flatMap(({ id, length }) => Array.from({ length }, (_, at) => ({ client: id.client, clock: id.clock + at })));

/** The items of the letters that a block shows, in their order. */
export const lettersShown = (block: Y.XmlElement): Y.Item[] =>
  block.toArray().flatMap((child) => (child instanceof Y.XmlText ? itemsShown(child).filter((item) => !item.deleted && item.content instanceof Y.ContentString) : []));

/** Where a letter came from first: one that a block holds as a copy came from where the block's `split` says. */
const firstOf =
  ({ creator, carried }: { creator: number | undefined; carried: readonly Carried[] }) =>
  (letter: LetterId): LetterId => {
    const run = carried.find(({ copy, length }) => letter.client === creator && letter.clock >= copy && letter.clock < copy + length);
    return run === undefined ? letter : { client: run.client, clock: run.clock + letter.clock - run.copy };
  };

/** Where some letters of a block came from first, by what the block says in its `split`, which may be gone with it. */
export const originsOf = (block: Y.XmlElement, [items, split]: [readonly Y.Item[], unknown]): LetterId[] =>
  letterIds(items).map(firstOf({ creator: idOfType(block)?.client, carried: typeof split === "string" ? carriedBy(split) : [] }));

/** The words that some items of a text hold. */
export const wordsOf = (items: readonly Y.Item[]): string => items.map(({ content }) => (content instanceof Y.ContentString ? content.str : "")).join("");
