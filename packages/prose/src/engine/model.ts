import { DocOpsSchema, DocViewSchema, type LiveDocument, type LiveVerdict, type LiveModel, type Schema, validate } from "@agentpages/protocol";
import * as Y from "yjs";
import { edit } from "../edit/edit.js";
import { read } from "../read/read.js";
import { arrived, malformed } from "./admit.js";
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

const mergeOf: LiveModel["merge"] = (document, update) => {
  const yjs = folded(document.parts);
  const change = recorded(yjs);
  const outcome = arrived(yjs, update);
  if (!outcome.ok) return outcome;
  const { lost, transaction } = outcome.value;
  const doubled = mended(yjs, [document, transaction]);
  return { ok: true, value: change([...doubled, ...repaired(yjs, { document, lost })]) };
};

const editOf: LiveModel["edit"] = (document, asked) => {
  const ops = checked(DocOpsSchema, asked);
  if (!ops.ok) return ops;
  const yjs = folded(document.parts);
  const was = documentIn(yjs);
  const result = edit(was, { ops: ops.value, random: randomIn(yjs, document) });
  if ("refusal" in result) return { ok: false, refusal: result.refusal };
  const { transform, text, notices } = result;
  const change = recorded(yjs);
  writing(yjs, [document, () => { written(yjs, [was, transform.doc]); }]);
  return { ok: true, value: { change: change([]), answer: { text, notices } } };
};

const restoreOf: LiveModel["restore"] = (document, earlier) => {
  const yjs = folded(document.parts);
  const change = recorded(yjs);
  const [now, then] = [documentIn(yjs), folded(earlier)];
  const was = new Set(elementsIn(yjs));
  writing(yjs, [
    document,
    () => {
      written(yjs, [now, documentIn(then)]);
      restoredFrom(elementsIn(yjs).filter((element) => !was.has(element)), then);
    },
  ]);
  return change([]);
};

const readOf: LiveModel["read"] = ({ parts }, asked) => {
  const view = checked(DocViewSchema, asked);
  if (!view.ok) return view;
  const result = read(documentIn(folded(parts)), view.value);
  return "refusal" in result ? { ok: false, refusal: result.refusal } : { ok: true, value: result };
};

const stateOf = ({ parts }: LiveDocument): Uint8Array => Y.encodeStateAsUpdate(folded(parts));

/** The model of a document: Yjs updates, checked and repaired, which an agent edits and reads as Markdown. */
export const proseModel: LiveModel = { state: stateOf, merge: mergeOf, restore: restoreOf, edit: editOf, read: readOf };
