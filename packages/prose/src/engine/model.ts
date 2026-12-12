import type { LiveChange, LiveDocument, LiveVerdict, LiveModel } from "@agentpages/protocol";
import * as Y from "yjs";
import { arrived } from "./admit.js";
import { changing, type Made, peeked, readIn } from "./cache.js";
import { editOf } from "./edited.js";
import { proseFiles } from "./files.js";
import { folded, recorded } from "./fold.js";
import { readOf } from "./reading.js";
import { mended, repaired, writing } from "./repair.js";
import { restoreWritten } from "./restored.js";

const mergeOf: LiveModel["merge"] = (document, update) =>
  changing(document, (yjs): [Made, LiveVerdict<LiveChange | null>] => {
    const change = recorded(yjs);
    const outcome = arrived(yjs, update);
    if (!outcome.ok) return ["spoiled", outcome];
    const made = change(repaired(yjs, { document, merged: outcome.value }));
    return [made, { ok: true, value: made }];
  });

const restoreOf: LiveModel["restore"] = (document, earlier) => {
  const now = readIn(document);
  return changing(document, (yjs): [Made, LiveChange | null] => {
    const change = recorded(yjs);
    const past = folded(earlier);
    let notices: string[] = [];
    writing(yjs, [
      document,
      () => {
        restoreWritten(yjs, [now, past]);
        notices = mended(yjs, { document, isNew: () => false });
      },
    ]);
    const made = change(notices);
    return [made, made];
  });
};

const stateOf = (document: LiveDocument): Uint8Array => Y.encodeStateAsUpdate(peeked(document));

/** The model of a document: Yjs updates, checked and repaired, which an agent edits and reads as Markdown. */
export const proseModel: LiveModel = { state: stateOf, merge: mergeOf, restore: restoreOf, edit: editOf, read: readOf, files: proseFiles };
