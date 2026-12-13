import * as Y from "yjs";
import { isSame } from "../entries/entries.js";

type Update = ReturnType<typeof Y.decodeUpdate>;

type Struct = Update["structs"][number];

/** Where the Yjs clients of Stores begin. Yjs gives an editor one below 2^32. */
export const STORE_CLIENTS: number = 2 ** 32;

/** The highest clock that an editor reaches: this leaves every sum of a clock and a length a safe integer. */
const MOST_CLOCK = 2 ** 32;

/** The update that does nothing, as Yjs writes it. */
const NOTHING = Uint8Array.of(0, 0);

/** An update as Yjs reads it, and whether the bytes are one. */
export const readUpdate = (bytes: Uint8Array): { isUpdate: boolean; update: Update } => {
  try {
    return { isUpdate: true, update: Y.decodeUpdate(bytes) };
  } catch {
    return { isUpdate: false, update: Y.decodeUpdate(NOTHING) };
  }
};

const endOf = ({ id: { clock }, length }: Struct): number => clock + length;

const isNew = (yjs: Y.Doc, struct: Struct): boolean => endOf(struct) > Y.getState(yjs.store, struct.id.client);

/** The Yjs clients under which an update brings something that the document does not have. */
export const writersIn = (yjs: Y.Doc, bytes: Uint8Array): string[] => {
  const brought = readUpdate(bytes).update.structs.filter((struct) => isNew(yjs, struct));
  return [...new Set(brought.map(({ id }) => String(id.client)))];
};

const NO_ENTRY = "The update is not one of this model: it writes something that is no entry of a map with one value.";

const isLater = ({ id }: Y.Item, named: Y.ID | null): boolean => named?.client === id.client && named.clock >= id.clock;

/** Whether an item is one value, or one that was deleted since. */
const isEntry = ({ content }: Y.Item): boolean => content instanceof Y.ContentDeleted || (content instanceof Y.ContentAny && content.arr.length === 1);

/**
 * What is wrong with an entry that an update writes. One that names an item on its right is none that a map of Yjs
 * writes, and it and one of several values can end as another value on another replica.
 */
const entryFault = (item: Y.Item, roots: readonly string[]): string | undefined => {
  if (!isEntry(item) || item.rightOrigin !== null || isLater(item, item.origin)) return NO_ENTRY;
  if (item.origin !== null) return undefined;
  const { parent, parentSub }: { parent: unknown; parentSub: string | null } = item;
  if (typeof parent !== "string" || parentSub === null) return NO_ENTRY;
  return roots.includes(parent) ? undefined : `There is no root ${parent} here. There are: ${roots.join(", ")}.`;
};

const structFault = (struct: Struct, [yjs, roots]: [Y.Doc, readonly string[]]): string | undefined => {
  if (struct.id.client >= STORE_CLIENTS && isNew(yjs, struct)) return "It writes as a Store, which no editor does.";
  if (endOf(struct) > MOST_CLOCK) return "It has a clock beyond 2^32, which no editor reaches.";
  if (struct instanceof Y.Item) return entryFault(struct, roots);
  return struct instanceof Y.GC ? NO_ENTRY : undefined;
};

/** What is wrong with an update before it is merged into a document with some roots, if anything. */
export const updateFault = ({ structs, ds }: Update, [yjs, roots]: [Y.Doc, readonly string[]]): string | undefined => {
  const ends = [...ds.clients.values()].flat().map(({ clock, len }) => clock + len);
  if (ends.some((end) => end > MOST_CLOCK)) return "It deletes at a clock beyond 2^32, which no editor reaches.";
  return structs.map((struct) => structFault(struct, [yjs, roots])).find((fault) => fault !== undefined);
};

const isValue = (struct: Struct): struct is Y.Item & { content: Y.ContentAny } => struct instanceof Y.Item && struct.content instanceof Y.ContentAny;

/** Whether two entries are the same one: after the same one before, of the same key, with the same value. */
const isOne = (held: Y.Item & { content: Y.ContentAny }, sent: Y.Item & { content: Y.ContentAny }): boolean =>
  Y.compareIDs(held.origin, sent.origin) && (sent.origin !== null || held.parentSub === sent.parentSub) && isSame(held.content.arr[0], sent.content.arr[0]);

/** Whether the document holds another entry where an update has this one. What was overwritten is not known any more. */
const isOther = (yjs: Y.Doc, struct: Struct): boolean => {
  if (isNew(yjs, struct)) return false;
  const held = Y.getItem(yjs.store, struct.id);
  return isValue(struct) && isValue(held) && !isOne(held, struct);
};

/** Whether an update has something else than the document under the same client and clock: two have written as one client. */
export const contradicts = ({ structs }: Update, yjs: Y.Doc): boolean => structs.some((struct) => isOther(yjs, struct));
