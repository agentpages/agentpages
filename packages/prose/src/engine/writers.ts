import * as Y from "yjs";

type Struct = ReturnType<typeof Y.decodeUpdate>["structs"][number];

const structsOf = (update: Uint8Array): Struct[] => {
  try {
    return Y.decodeUpdate(update).structs;
  } catch {
    return [];
  }
};

/** The structs of an update that bring something that the document does not have. None for bytes that Yjs cannot read. */
export const freshIn = (yjs: Y.Doc, update: Uint8Array): Struct[] => structsOf(update).filter(({ id, length }) => id.clock + length > Y.getState(yjs.store, id.client));

/** The Yjs clients under which an update brings something that the document does not have. */
export const writersIn = (yjs: Y.Doc, update: Uint8Array): string[] => [...new Set(freshIn(yjs, update).map(({ id }) => String(id.client)))];

/** What Yjs leaves of either half of a pair that a letter was typed into. */
export const HALF = "�";

/** Whether the document holds something else where an update has letters. What was deleted is not known any more. */
const isRewritten =
  (yjs: Y.Doc) =>
  (struct: Struct): boolean => {
    if (!(struct instanceof Y.Item) || !(struct.content instanceof Y.ContentString)) return false;
    const { id, content: { str } } = struct;
    const known = Math.min(str.length, Y.getState(yjs.store, id.client) - id.clock);
    for (let at = 0; at < known; ) {
      const held = Y.getItem(yjs.store, Y.createID(id.client, id.clock + at));
      const from = id.clock + at - held.id.clock;
      if (isOtherThan(held, { from, letters: str.slice(at, known) })) return true;
      at += held.length - from;
    }
    return false;
  };

interface Letters {
  /** How many of an item's own come before them. */
  from: number;
  letters: string;
}

const isOtherThan = (held: Y.Item | Y.GC, { from, letters }: Letters): boolean => {
  if (!(held instanceof Y.Item) || held.content instanceof Y.ContentDeleted) return false;
  if (!(held.content instanceof Y.ContentString)) return true;
  return held.content.str.slice(from).split("").some((letter, at) => at < letters.length && letter !== HALF && letter !== letters.charAt(at));
};

/** Whether an update has other letters than the document under the same client and clocks: two have written as one client. */
export const rewrites = (yjs: Y.Doc, update: Uint8Array): boolean => structsOf(update).some(isRewritten(yjs));
