import { DocOpsSchema, DocViewSchema, type LiveChange, type LiveEdited, type LiveVerdict, type LiveModel, type Schema, validate } from "@agentpages/protocol";
import { edit } from "../edit/edit.js";
import { read } from "../read/read.js";
import { arrived, malformed } from "./admit.js";
import { changing, type Made, peeked, readIn, stateOf } from "./cache.js";
import { folded, recorded } from "./fold.js";
import { randomIn, repaired, writing } from "./repair.js";
import { restoreWritten } from "./restored.js";
import { written } from "./write.js";
import { rewrites, writersIn } from "./writers.js";

const checked = <T>(schema: Schema<T>, input: unknown): LiveVerdict<T> => {
  const result = validate(schema, input);
  if (result.ok) return result;
  const [{ message, path = [] }] = result.issues;
  return malformed([path.join("."), message].filter(Boolean).join(": "));
};

const REWRITTEN: LiveVerdict<never> = {
  ok: false,
  refusal: { error: "InvalidParams", code: "writer_taken", message: "The document has other letters where the update has these: two editors write as one Yjs client." },
};

const writersOf: LiveModel["writers"] = (document, update) => writersIn(peeked(document), update);

const mergeOf: LiveModel["merge"] = (document, update) =>
  changing(document, (yjs): [Made, LiveVerdict<LiveChange | null>] => {
    if (rewrites(yjs, update)) return [null, REWRITTEN];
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
    const { transform, text, notices } = result;
    const change = recorded(yjs);
    writing(yjs, [document, () => { written(yjs, [was, transform.doc]); }]);
    const made = change([]);
    return [made, { ok: true, value: { change: made, answer: { text, notices } } }];
  });
};

const restoreOf: LiveModel["restore"] = (document, earlier) => {
  const now = readIn(document);
  return changing(document, (yjs): [Made, LiveChange | null] => {
    const change = recorded(yjs);
    const past = folded(earlier);
    writing(yjs, [document, () => { restoreWritten(yjs, [now, past]); }]);
    const made = change([]);
    return [made, made];
  });
};

const readOf: LiveModel["read"] = (document, asked) => {
  const view = checked(DocViewSchema, asked);
  if (!view.ok) return view;
  const result = read(readIn(document), view.value);
  return "refusal" in result ? { ok: false, refusal: result.refusal } : { ok: true, value: result };
};

/** The model of a document: Yjs updates, checked and repaired, which an agent edits and reads as Markdown. */
export const proseModel: LiveModel = { state: stateOf, writers: writersOf, merge: mergeOf, restore: restoreOf, edit: editOf, read: readOf };
