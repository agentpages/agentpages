import { DocOpsSchema, DocViewSchema, type LiveChange, type LiveDocument, type LiveEdited, type LiveVerdict, type LiveModel, type Schema, validate } from "@agentpages/protocol";
import * as Y from "yjs";
import { edit } from "../edit/edit.js";
import { read } from "../read/read.js";
import { arrived, malformed } from "./admit.js";
import { changing, type Made, peeked, readIn } from "./cache.js";
import { folded, recorded } from "./fold.js";
import { mended, randomIn, repaired, writing } from "./repair.js";
import { restoreWritten } from "./restored.js";
import { editWritten } from "./write.js";

const checked = <T>(schema: Schema<T>, input: unknown): LiveVerdict<T> => {
  const result = validate(schema, input);
  if (result.ok) return result;
  const [{ message, path = [] }] = result.issues;
  return malformed([path.join("."), message].filter(Boolean).join(": "));
};

const mergeOf: LiveModel["merge"] = (document, update) =>
  changing(document, (yjs): [Made, LiveVerdict<LiveChange | null>] => {
    const change = recorded(yjs);
    const outcome = arrived(yjs, update);
    if (!outcome.ok) return ["spoiled", outcome];
    const made = change(repaired(yjs, { document, merged: outcome.value }));
    return [made, { ok: true, value: made }];
  });

const editOf: LiveModel["edit"] = (document, asked) => {
  const ops = checked(DocOpsSchema, asked);
  if (!ops.ok) return ops;
  const was = readIn(document);
  return changing(document, (yjs): [Made, LiveVerdict<LiveEdited>] => {
    const result = edit(was, { ops: ops.value, random: randomIn(yjs, document) });
    if ("refusal" in result) return [null, { ok: false, refusal: result.refusal }];
    const { transform, text, notices, files } = result;
    const change = recorded(yjs);
    writing(yjs, [document, () => { editWritten(yjs, transform); }]);
    const made = change([]);
    return [made, { ok: true, value: { change: made, answer: { text, notices }, files } }];
  });
};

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

const readOf: LiveModel["read"] = (document, asked) => {
  const view = checked(DocViewSchema, asked);
  if (!view.ok) return view;
  const result = read(readIn(document), view.value);
  return "refusal" in result ? { ok: false, refusal: result.refusal } : { ok: true, value: result };
};

const stateOf = (document: LiveDocument): Uint8Array => Y.encodeStateAsUpdate(peeked(document));

/** The model of a document: Yjs updates, checked and repaired, which an agent edits and reads as Markdown. */
export const proseModel: LiveModel = { state: stateOf, merge: mergeOf, restore: restoreOf, edit: editOf, read: readOf };
