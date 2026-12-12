import * as Y from "yjs";
import { bytesOf } from "./writing.js";

/** What Yjs writes of an item beside what it holds: its id, and those of the items around it or the map it is in. */
const ITEM = 40;

const weightIn = (struct: Y.Item | Y.GC): number => (struct instanceof Y.Item ? ITEM + (struct.content instanceof Y.ContentType ? 0 : bytesOf(struct.content.getContent())) : 0);

/** At most how many bytes an update takes that brings back what a transaction took out, and what it wrote. */
export const weightOf = (transaction: Y.Transaction): number => {
  const { doc, deleteSet, beforeState } = transaction;
  let weight = 0;
  Y.iterateDeletedStructs(transaction, deleteSet, (struct) => { weight += weightIn(struct); });
  const written = doc.store.clients.get(doc.clientID) ?? [];
  const from = beforeState.get(doc.clientID) ?? 0;
  for (let at = written.length - 1; (written[at]?.id.clock ?? -1) >= from; at -= 1) weight += written.slice(at, at + 1).reduce((sum, struct) => sum + weightIn(struct), 0);
  return weight;
};
