import type { LiveDocument } from "@agentpages/protocol";
import * as Y from "yjs";
import { refuseDepth, refuseExcess } from "../edit/limits.js";
import { EditRefused } from "../edit/refusal.js";
import { entriesIn, writeEntries } from "../entries/entries.js";
import { type Layout, rootsOf } from "../things/things.js";
import { admit } from "./admit.js";
import { mended } from "./mend.js";
import { asStore } from "./store.js";
import { contradicts, readUpdate, updateFault } from "./update.js";

const checkUpdate = (yjs: Y.Doc, [layout, update]: [Layout, Uint8Array]): void => {
  const read = readUpdate(update);
  if (read === null) throw new EditRefused("update_form", "The bytes are no Yjs update of version 1.");
  if (contradicts(read, yjs)) throw new EditRefused("writer_taken", "The document has other values where the update has these: two editors write as one Yjs client.");
  const fault = updateFault(read, [yjs, rootsOf(layout)]);
  if (fault !== undefined) throw new EditRefused("update_form", fault);
};

const isComplete = ({ store }: Y.Doc): boolean => store.pendingStructs === null && store.pendingDs === null;

/** Merges an update, or throws why not. Returns what it mended, in words. */
export const merged = (yjs: Y.Doc, [layout, document, update]: [Layout, LiveDocument, Uint8Array]): string[] => {
  checkUpdate(yjs, [layout, update]);
  const roots = rootsOf(layout);
  const was = entriesIn(yjs, roots);
  Y.applyUpdate(yjs, update);
  if (!isComplete(yjs)) throw new EditRefused("update_form", "The update builds on one that the document does not hold.");
  const now = entriesIn(yjs, roots);
  admit(layout, [was, now]);
  refuseExcess(layout, [was, now]);
  const { entries, notices } = mended(layout, [was, now]);
  refuseDepth(layout, entries);
  asStore(yjs, [document, () => { writeEntries(yjs, [now, entries]); }]);
  return notices;
};
