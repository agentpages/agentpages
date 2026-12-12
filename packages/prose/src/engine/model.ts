import { DocOpsSchema, DocViewSchema, type LiveChange, type LiveEdited, type LiveVerdict, type LiveModel, type Schema, validate } from "@agentpages/protocol";
import { edit } from "../edit/edit.js";
import { read } from "../read/read.js";
import { malformed } from "./admit.js";
import { changing, type Made, readIn, stateOf } from "./cache.js";
import { editWritten } from "./edited.js";
import { folded, recorded } from "./fold.js";
import { largeRowIn } from "./large.js";
import { mergeOf, writersOf } from "./merge.js";
import { randomIn, restored, writing } from "./repair.js";

const checked = <T>(schema: Schema<T>, input: unknown): LiveVerdict<T> => {
  const result = validate(schema, input);
  if (result.ok) return result;
  const [{ message, path = [] }] = result.issues;
  return malformed([path.join("."), message].filter(Boolean).join(": "));
};

const editOf: LiveModel["edit"] = (document, { edit: asked, maxUpdateBytes }) => {
  const ops = checked(DocOpsSchema, asked);
  if (!ops.ok) return ops;
  const was = readIn(document);
  return changing(document, (yjs): [Made, LiveVerdict<LiveEdited>] => {
    const result = edit(was, { ops: ops.value, random: randomIn(yjs, document) });
    if ("refusal" in result) return [null, { ok: false, refusal: result.refusal }];
    const { transform, text, notices, files } = result;
    const tooLarge = largeRowIn({ was, now: transform.doc, maxUpdateBytes });
    if (tooLarge !== undefined) return [null, { ok: false, refusal: tooLarge }];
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
    const made = change(restored(yjs, { document, now, past }));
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
