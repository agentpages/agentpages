import { carriedOf, letterIds, lettersShown, originsOf, splitOf } from "@agentpages/prose";
import * as Y from "yjs";

type Place = Y.Item["parent"];

const isBlock = (type: unknown): type is Y.XmlElement => type instanceof Y.XmlElement;

const blockAround = (body: Y.XmlFragment, place: Place): Y.XmlElement | undefined => {
  if (!(place instanceof Y.AbstractType) || place.parent === null) return undefined;
  return place.parent === body && isBlock(place) ? place : blockAround(body, place.parent);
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
  return body.toArray().filter(isBlock).filter((block) => blocks.has(block));
};

const idOf = (block: unknown): string | undefined => (isBlock(block) ? block.getAttribute("id") : undefined);

/** Puts a copy of the last of some blocks after itself if it is there, or else after the nearest one before it that is. */
const putBack = (to: Y.XmlFragment, blocks: readonly unknown[]): void => {
  const block = blocks.at(-1);
  if (!isBlock(block)) return;
  const ids = to.toArray().map(idOf);
  const places = blocks.map(idOf).map((id) => (id === undefined ? -1 : ids.indexOf(id)));
  const [own, nearest] = [places.at(-1), places.findLast((place) => place !== -1)];
  const copy = block.clone();
  to.insert((nearest ?? -1) + 1, [copy]);
  if (own !== -1) copy.removeAttribute("id");
  saysWhence(copy, block);
};

/** Says in its `split` that the letters of a copy came from those of the block it copies, so that the Store leaves them once. */
const saysWhence = (copy: Y.XmlElement, block: Y.XmlElement): void => {
  const letters = lettersShown(block);
  if (letters.length === 0) copy.removeAttribute("split");
  else copy.setAttribute("split", splitOf(carriedOf(originsOf(block, [letters, block.getAttribute("split")]), letterIds(lettersShown(copy)))));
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
