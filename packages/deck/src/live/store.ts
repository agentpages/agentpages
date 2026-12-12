import type { LiveDocument } from "@agentpages/protocol";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import * as Y from "yjs";
import type { RandomNumber } from "../things/order.js";
import { STORE_CLIENTS } from "./update.js";

/** A number below 2^32 that is the same for the same text. */
const numberFor = (text: string): number => new DataView(sha256(utf8ToBytes(text)).buffer).getUint32(0);

/** A document as Yjs holds it, with its roots opened. */
export const heldIn = (parts: readonly Uint8Array[], roots: readonly string[]): Y.Doc => {
  const yjs = new Y.Doc();
  for (const root of roots) yjs.getMap(root);
  for (const part of parts) Y.applyUpdate(yjs, part);
  return yjs;
};

/** What something does to a document, as one update. Null when it does nothing. */
export const updateBy = (yjs: Y.Doc, act: () => void): Uint8Array | null => {
  const made: Uint8Array[] = [];
  yjs.on("update", (update: Uint8Array) => {
    made.push(update);
  });
  act();
  return made.length === 0 ? null : Y.mergeUpdates(made);
};

/** Numbers for what a Store chooses, the same whenever the same document is changed. */
export const chance = (yjs: Y.Doc, { session }: LiveDocument): RandomNumber => {
  const seed = `${session}/${String(Y.encodeStateVector(yjs))}`;
  let drawn = 0;
  return () => {
    drawn += 1;
    return numberFor(`${seed}/${String(drawn)}`) / STORE_CLIENTS;
  };
};

/** Writes in the name of the Store, as a client that no editor is. */
export const asStore = (yjs: Y.Doc, [{ session }, write]: [LiveDocument, () => void]): void => {
  yjs.clientID = STORE_CLIENTS + numberFor(session);
  yjs.transact(write);
};
