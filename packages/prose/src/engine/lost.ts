import * as Y from "yjs";

/** The letters of a struct that no deletion of the update names. */
const unnamed = ({ ds }: Pick<ReturnType<typeof Y.decodeUpdate>, "ds">, struct: Y.GC | Y.Item): string => {
  if (!(struct instanceof Y.Item) || !(struct.content instanceof Y.ContentString)) return "";
  const { client, clock } = struct.id;
  const ranges = ds.clients.get(client) ?? [];
  const isNamed = (at: number): boolean => ranges.some((range) => at >= range.clock && at < range.clock + range.len);
  return struct.content.str.replaceAll(/[^]/gu, (letter: string, at: number) => (isNamed(clock + at) ? "" : letter));
};

/** What somebody typed that applying an update deletes, although the update does not say to. */
export const lostBy = (doc: Y.Doc, update: Uint8Array): string => {
  const decoded = Y.decodeUpdate(update);
  const lost: string[] = [];
  const look = (transaction: Y.Transaction): void => {
    Y.iterateDeletedStructs(transaction, transaction.deleteSet, (struct) => {
      lost.push(unnamed(decoded, struct));
    });
  };
  doc.on("beforeObserverCalls", look);
  Y.applyUpdate(doc, update);
  doc.off("beforeObserverCalls", look);
  return lost.join("");
};
