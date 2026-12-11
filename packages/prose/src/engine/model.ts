import { DocOpsSchema, DocViewSchema, type LiveChange, type LiveDocument, type LiveEdited, type LiveVerdict, type LiveModel, type Schema, validate } from "@agentpages/protocol";
import * as Y from "yjs";
import { edit } from "../edit/edit.js";
import { read } from "../read/read.js";
import { arrived, malformed } from "./admit.js";
import { changing, type Made, peeked, readIn } from "./cache.js";
import { documentIn, elementsIn, folded, recorded } from "./fold.js";
import { randomIn, repaired, writing } from "./repair.js";
import { once, restoredFrom } from "./splits.js";
import { written } from "./write.js";

const checked = <T>(schema: Schema<T>, input: unknown): LiveVerdict<T> => {
  const result = validate(schema, input);
  if (result.ok) return result;
  const [{ message, path = [] }] = result.issues;
  return malformed([path.join("."), message].filter(Boolean).join(": "));
};

/** Leaves once what is there twice, and says so. */
const mended = (yjs: Y.Doc, [document, transaction]: [LiveDocument, Y.Transaction]): string[] => {
  let notices: string[] = [];
  writing(yjs, [
    document,
    () => {
      notices = once(yjs, transaction);
    },
  ]);
  return notices;
};

const mergeOf: LiveModel["merge"] = (document, update) =>
  changing(document, (yjs): [Made, LiveVerdict<LiveChange | null>] => {
    const change = recorded(yjs);
    const outcome = arrived(yjs, update);
    if (!outcome.ok) return ["spoiled", outcome];
    const { lost, transaction } = outcome.value;
    const doubled = mended(yjs, [document, transaction]);
    const made = change([...doubled, ...repaired(yjs, { document, lost, transaction })]);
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
    const then = folded(earlier);
    const was = new Set(elementsIn(yjs));
    writing(yjs, [
      document,
      () => {
        written(yjs, [now, documentIn(then)]);
        restoredFrom(elementsIn(yjs).filter((element) => !was.has(element)), then);
      },
    ]);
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

const stateOf = (document: LiveDocument): Uint8Array => Y.encodeStateAsUpdate(peeked(document));

/** The model of a document: Yjs updates, checked and repaired, which an agent edits and reads as Markdown. */
export const proseModel: LiveModel = { state: stateOf, merge: mergeOf, restore: restoreOf, edit: editOf, read: readOf };
