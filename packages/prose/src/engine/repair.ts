import type { LiveDocument } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { onceEach } from "../model/copies.js";
import type { Random } from "../model/ids.js";
import type { Broken } from "./broken.js";
import { clientOf, randomFrom } from "./digest.js";
import { textOf } from "./fold.js";
import { mended } from "./mended.js";
import { restoreWritten } from "./restored.js";

/** Ids for new blocks, the same whenever the same document is changed. */
export const randomIn = (yjs: Y.Doc, { session }: LiveDocument): Random => randomFrom(`${session}/${String(Y.encodeStateVector(yjs))}`);

/** Writes into a live document in the name of the Store. */
export const writing = (yjs: Y.Doc, [{ session }, write]: [LiveDocument, () => void]): void => {
  yjs.clientID = clientOf(session);
  yjs.transact(write);
};

/**
 * Repairs a live document after a merge, and says what was repaired: one of letters that are the same letter, an id of
 * its own on every block, a block for every letter, and a cell in every place of a table.
 */
export const repaired = (yjs: Y.Doc, { document, broken }: { document: LiveDocument; broken: Broken }): string[] => {
  let notices: string[] = [];
  if (!broken.again && !broken.blocks) return notices;
  writing(yjs, [
    document,
    () => {
      const isCut = broken.again && onceEach(textOf(yjs));
      if (isCut || broken.blocks) notices = mended(yjs, { random: randomIn(yjs, document), isNew: broken.isNew });
    },
  ]);
  return notices;
};

/** Makes a live document what an earlier one was, whose tables are whole, and says what was repaired. */
export const restored = (yjs: Y.Doc, { document, now, past }: { document: LiveDocument; now: Node; past: Y.Doc }): string[] => {
  let notices: string[] = [];
  writing(yjs, [
    document,
    () => {
      restoreWritten(yjs, [now, past]);
      notices = mended(yjs, { random: randomIn(yjs, document), isNew: () => false });
    },
  ]);
  return notices;
};
