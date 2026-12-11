import * as Y from "yjs";
import { cut } from "../model/text.js";
import { blockIn, elementsIn } from "./blocks.js";
import { fragmentOf, textElementsIn } from "./fold.js";
import { onLetters } from "./write.js";

const SHOWN = 80;

/** What an update may bring that is there already. */
export interface Suspect {
  /** The ids of its new blocks. */
  blocks: Y.ID[];
  /** How many letters it deletes that someone else deleted before it came. */
  letters: number;
}

/** A block and where it was put. */
interface Placed {
  element: Y.XmlElement;
  item: Y.Item;
}

type Pair = [Y.XmlElement, Y.XmlElement];

/** How many letters of a range are gone. */
const goneIn = (yjs: Y.Doc, { client, range }: { client: number; range: { clock: number; len: number } }): number => {
  const end = Math.min(range.clock + range.len, Y.getState(yjs.store, client));
  let gone = 0;
  for (let { clock } = range; clock < end; ) {
    const item = Y.getItem(yjs.store, Y.createID(client, clock));
    const next = Math.min(end, item.id.clock + item.length);
    gone += item.deleted ? next - clock : 0;
    clock = next;
  }
  return gone;
};

const isBlock = (struct: unknown): struct is Y.Item & { content: Y.ContentType } => struct instanceof Y.Item && struct.content instanceof Y.ContentType && struct.content.type instanceof Y.XmlElement;

/** What there is to suspect of an update before it is merged. */
export const suspectIn = (yjs: Y.Doc, update: Uint8Array): Suspect => {
  const { structs, ds } = Y.decodeUpdate(update);
  const deleted = [...ds.clients].flatMap(([client, ranges]) => ranges.map((range) => goneIn(yjs, { client, range })));
  return { blocks: structs.filter(isBlock).map(({ id }) => id), letters: deleted.reduce((sum, count) => sum + count, 0) };
};

/** Whether two people put their blocks at one place, neither having seen the other's. */
const isBeside = (one: Y.Item, other: Y.Item): boolean =>
  one.id.client !== other.id.client && Y.compareIDs(one.origin, other.origin) && Y.compareIDs(one.rightOrigin, other.rightOrigin);

/** The blocks of a document, in their order. */
const placedIn = (yjs: Y.Doc): Placed[] => {
  const items = [...yjs.store.clients.values()].flat().filter(isBlock);
  const byElement = new Map(items.map((item): [unknown, Y.Item] => [item.content.type, item]));
  return textElementsIn(fragmentOf(yjs)).flatMap((element) => {
    const item = byElement.get(element);
    return item === undefined ? [] : [{ element, item }];
  });
};

/** Every block that an update brought, with one that another person put at the same place. */
const pairsIn = (yjs: Y.Doc, { blocks }: Suspect): Pair[] => {
  const isNew = ({ item }: Placed): boolean => blocks.some((id) => Y.compareIDs(id, item.id));
  const placed = placedIn(yjs);
  return placed.flatMap((first, at) =>
    placed
      .slice(at + 1)
      .filter((last) => (isNew(first) || isNew(last)) && isBeside(first.item, last.item))
      .map((last): Pair => [first.element, last.element]),
  );
};

/** The last words of so many letters that two texts share. */
const sharedIn = ([one, other]: [string, string], letters: number): string | undefined =>
  Array.from({ length: one.length - letters + 1 }, (_, at) => one.slice(at, at + letters)).findLast((words) => other.includes(words));

/** Takes the words that two blocks share out of the first, and the block with them when they are all it has. */
const onceIn = ([pair, letters]: [Pair, number]): string[] => {
  const [first] = pair;
  const texts: [string, string] = [blockIn(pair[0]).textContent, blockIn(pair[1]).textContent];
  const words = sharedIn(texts, letters);
  if (words === undefined) return [];
  const from = texts[0].lastIndexOf(words);
  onLetters(first, {
    from,
    to: from + letters,
    act: (text, { at, length }) => {
      text.delete(at, length);
    },
  });
  const { parent } = first;
  if (texts[0] === words && parent instanceof Y.XmlFragment) parent.delete(elementsIn(parent).indexOf(first), 1);
  return [words];
};

/**
 * Two people who split a block at once both write the words after the split into a block of their own. It shows in
 * three things: their blocks are at one place, both deleted the same letters, and their blocks share that many.
 */
export const once = (yjs: Y.Doc, suspect: Suspect): string[] =>
  suspect.letters === 0
    ? []
    : pairsIn(yjs, suspect)
        .flatMap((pair) => onceIn([pair, suspect.letters]))
        .map((words) => `Two people split a block at once. The words after the split were there twice: "${cut(words, SHOWN)}"`);
