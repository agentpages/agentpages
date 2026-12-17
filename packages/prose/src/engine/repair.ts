import type { LiveDocument } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { onceEach } from "../model/copies.js";
import { type Housed, housedAgain } from "../model/homes.js";
import type { Merged } from "./arrived.js";
import { areClaims, claimsSettled } from "./claims.js";
import { randomIn, textOf, writing } from "./fold.js";
import { mended } from "./mended.js";
import { restoreWritten } from "./restored.js";

/** What a merge left to mend, and the threads on blocks before it. */
interface Repairing {
  document: LiveDocument;
  merged: Merged;
  housed: readonly Housed[];
}

/**
 * Repairs a live document after a merge, and says what was repaired: the first of two opposite decisions, what is said
 * in the name of an author who does not, one of letters that are the same letter, an id of its own on every block, a
 * block for every letter, a cell in every place of a table, and every thread on the block it was on.
 */
export const repaired = (yjs: Y.Doc, { document, merged: { blocks, isNew, claims }, housed }: Repairing): string[] =>
  writing(yjs, [
    document,
    () => {
      const told = claimsSettled(yjs, claims);
      const isCut = onceEach(textOf(yjs));
      const notices = isCut || blocks || areClaims(claims) ? told.concat(mended(yjs, { random: randomIn(yjs, document), isNew })) : told;
      housedAgain(textOf(yjs), housed);
      return notices;
    },
  ]);

/** Makes a live document what an earlier one was, whose tables are whole, and says what was repaired. */
export const restored = (yjs: Y.Doc, { document, now, past }: { document: LiveDocument; now: Node; past: Y.Doc }): string[] =>
  writing(yjs, [
    document,
    () => {
      const later = restoreWritten(yjs, [now, past]);
      const notices = mended(yjs, { random: randomIn(yjs, document) });
      housedAgain(textOf(yjs), later);
      return notices;
    },
  ]);
