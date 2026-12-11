import * as Y from "yjs";

type Place = Y.Item["parent"];

const blockAround = (body: Y.XmlFragment, place: Place): Y.XmlElement | undefined => {
  if (!(place instanceof Y.AbstractType) || place.parent === null) return undefined;
  return place.parent === body && place instanceof Y.XmlElement ? place : blockAround(body, place.parent);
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

/** The blocks that hold what some updates wrote, in their order. */
const blocksWith = (body: Y.XmlFragment, updates: readonly Uint8Array[]): Y.XmlElement[] => {
  const { doc } = body;
  if (doc === null) return [];
  const items = updates.flatMap((update) => itemsOf(doc, update));
  const blocks = new Set(items.map(({ parent }) => blockAround(body, parent)));
  return body.toArray().filter((block) => block instanceof Y.XmlElement).filter((block) => blocks.has(block));
};

const idOf = (block: unknown): string | undefined => (block instanceof Y.XmlElement ? block.getAttribute("id") : undefined);

/** Puts a copy of the last of some blocks after itself if it is there, or else after the nearest one before it that is. */
const putBack = (to: Y.XmlFragment, blocks: readonly unknown[]): void => {
  const block = blocks.at(-1);
  if (!(block instanceof Y.XmlElement)) return;
  const ids = to.toArray().map(idOf);
  const places = blocks.map(idOf).map((id) => (id === undefined ? -1 : ids.indexOf(id)));
  const [own, nearest] = [places.at(-1), places.findLast((place) => place !== -1)];
  const copy: Y.XmlElement = block.clone();
  to.insert((nearest ?? -1) + 1, [copy]);
  if (own !== -1) copy.removeAttribute("id");
};

/**
 * Copies into `to` every block of `from` that holds what some updates wrote. It is for updates that cannot be merged:
 * the document they were made in is no longer the Store's. The words are kept, as blocks of their own.
 */
export const rescue = (to: Y.XmlFragment, { from, updates }: { from: Y.XmlFragment; updates: readonly Uint8Array[] }): void => {
  const blocks = from.toArray();
  blocksWith(from, updates)
    .toReversed()
    .forEach((block) => {
      putBack(to, blocks.slice(0, blocks.indexOf(block) + 1));
    });
};
