import type { LiveDocument } from "@agentpages/protocol";
import * as Y from "yjs";
import type { Random } from "../model/ids.js";
import { quoted } from "../model/text.js";
import { clientOf, randomFrom } from "./digest.js";

/** Ids for new blocks, the same whenever the same document is changed. */
export const randomIn = (yjs: Y.Doc, { session }: LiveDocument): Random => randomFrom(`${session}/${Y.encodeStateVector(yjs).join(",")}`);

/** Writes into a live document in the name of the Store. */
export const writing = (yjs: Y.Doc, [{ session }, write]: [LiveDocument, () => void]): void => {
  yjs.clientID = clientOf(session);
  yjs.transact(write);
};

export const restored = (text: string): string => `Words typed into a block that someone else removed or moved were put back at the end: ${quoted(text)}`;

export const identified = (count: number): string => `Blocks without an id of their own got one: ${String(count)}.`;
