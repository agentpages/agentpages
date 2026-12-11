import * as Y from "yjs";

type Decoded = ReturnType<typeof Y.decodeUpdate>;

/** The letters of a struct that an update does not say to delete. */
const unnamed = ({ ds }: Pick<Decoded, "ds">, struct: unknown): string => {
  if (!(struct instanceof Y.Item) || !(struct.content instanceof Y.ContentString)) return "";
  const { client, clock } = struct.id;
  const ranges = ds.clients.get(client) ?? [];
  const isNamed = (at: number): boolean => ranges.some((range) => at >= range.clock && at < range.clock + range.len);
  return struct.content.str.replaceAll(/[^]/gu, (letter: string, at: number) => (isNamed(clock + at) ? "" : letter));
};

/** What an update wrote in a place that had been deleted for good. */
const buried = (doc: Y.Doc, { decoded, known }: { decoded: Decoded; known: Map<number, number> }): string =>
  decoded.structs
    .filter(({ id }) => id.clock >= (known.get(id.client) ?? 0) && Y.getItem(doc.store, id) instanceof Y.GC)
    .map((struct) => unnamed(decoded, struct))
    .join("");

/** What somebody typed that applying an update deletes, although the update does not say to. */
export const lostBy = (doc: Y.Doc, update: Uint8Array): string => {
  const decoded = Y.decodeUpdate(update);
  const known = Y.decodeStateVector(Y.encodeStateVector(doc));
  const lost: string[] = [];
  const look = (transaction: Y.Transaction): void => {
    Y.iterateDeletedStructs(transaction, transaction.deleteSet, (struct) => {
      lost.push(unnamed(decoded, struct));
    });
  };
  doc.on("beforeObserverCalls", look);
  Y.applyUpdate(doc, update);
  doc.off("beforeObserverCalls", look);
  return lost.join("") + (doc.store.pendingStructs === null ? buried(doc, { decoded, known }) : "");
};
