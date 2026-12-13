import * as Y from "yjs";
import { AGAIN, TEXT } from "../model/names.js";
import { STORES } from "./digest.js";

/**
 * The highest clock an update may reach. A clock counts what one editor ever wrote into a document, and an editor that
 * types ten letters a second for a year reaches 2^29: this leaves room eight times over, and keeps every sum of a clock
 * and a length a safe integer.
 */
const MOST_CLOCK = 2 ** 32;

type Update = ReturnType<typeof Y.decodeUpdate>;

type Struct = Update["structs"][number];

const CONTENTS = [Y.ContentString, Y.ContentFormat, Y.ContentAny, Y.ContentDeleted];

const isKnown = ({ content }: Y.Item): boolean => CONTENTS.some((kind) => content instanceof kind) || (content instanceof Y.ContentType && content.type instanceof Y.Map);

const endOf = ({ id, length }: Struct): number => id.clock + length;

/** Whether a struct is one of a Store, beyond 2^32 where no editor's client is, and new to the document. */
const isTheStores = (yjs: Y.Doc, struct: Struct): boolean => struct.id.client >= STORES && endOf(struct) > Y.getState(yjs.store, struct.id.client);

/** Whether an item is made of what its own writer made later. */
const isAhead = ({ id, origin, rightOrigin, parent }: Y.Item): boolean => [origin, rightOrigin, parent].some((named) => named instanceof Y.ID && named.client === id.client && named.clock >= id.clock);

/** The root that an item says it is in, if it says so and a document has none of that name. */
const strayRoot = ({ parent }: Y.Item): string | undefined => (typeof parent === "string" && parent !== TEXT && parent !== AGAIN ? parent : undefined);

const itemFault = (item: Y.Item): string | undefined => {
  if (!isKnown(item)) return "The update is not one of a document: it holds content that a document has not.";
  if (isAhead(item)) return "The update is not one of a document: it names what its writer made later.";
  const stray = strayRoot(item);
  return stray === undefined ? undefined : `The update is not one of a document: a document has no root ${stray}.`;
};

const structFault =
  (yjs: Y.Doc) =>
  (struct: Struct): string | undefined => {
    if (isTheStores(yjs, struct)) return "It writes as a Store, which no editor does.";
    if (endOf(struct) > MOST_CLOCK) return "It has a clock beyond 2^32, which no editor reaches.";
    return struct instanceof Y.Item ? itemFault(struct) : undefined;
  };

const isFar = ({ clock, len }: { clock: number; len: number }): boolean => clock + len > MOST_CLOCK;

/** An update as Yjs reads it, or null for bytes that are none. */
const decoded = (update: Uint8Array): Update | null => {
  try {
    return Y.decodeUpdate(update);
  } catch {
    return null;
  }
};

/** What is wrong with an update before it is merged, if anything. */
export const unfitIn = (yjs: Y.Doc, update: Uint8Array): string | undefined => {
  const read = decoded(update);
  if (read === null) return "The update is none that Yjs reads.";
  if ([...read.ds.clients.values()].some((ranges) => ranges.some(isFar))) return "It deletes at a clock beyond 2^32, which no editor reaches.";
  return read.structs.map(structFault(yjs)).find((fault) => fault !== undefined);
};
