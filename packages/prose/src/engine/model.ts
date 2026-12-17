import type { DocNames, LiveChange, LiveDocument, LiveModel } from "@agentpages/protocol";
import { wordsRead } from "../review/words.js";
import { changing, type Made, readIn, stateOf } from "./cache.js";
import { editOf } from "./editing.js";
import { proseFiles } from "./files.js";
import { folded, recorded } from "./fold.js";
import { mergeOf, writersOf } from "./merge.js";
import { readOf } from "./reading.js";
import { restored } from "./repair.js";

const restoreOf: LiveModel["restore"] = (document, earlier) => {
  const now = readIn(document);
  return changing(document, (yjs): [Made, LiveChange | null] => {
    const change = recorded(yjs);
    const past = folded(earlier);
    const made = change(restored(yjs, { document, now, past }));
    return [made, made];
  });
};

/** Section 5.4 of the spec: the words that carry each thread. */
const anchorsOf = (document: LiveDocument, names: DocNames): Record<string, string> => wordsRead(readIn(document), names);

/** The model of a document: Yjs updates, checked and repaired, which an agent edits and reads as Markdown. */
export const proseModel: LiveModel = { state: stateOf, writers: writersOf, merge: mergeOf, restore: restoreOf, edit: editOf, read: readOf, anchors: anchorsOf, files: proseFiles };
