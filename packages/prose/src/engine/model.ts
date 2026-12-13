import { DocOpsSchema, DocViewSchema, type LiveModel, type LiveVerdict, type Schema, validate } from "@agentpages/protocol";
import { edit } from "../edit/edit.js";
import { read } from "../read/read.js";
import { malformed } from "./admit.js";
import { editWritten } from "./edited.js";
import { proseOf, type ProseUse } from "./live.js";
import { strayInDocument } from "./strays.js";

const checked = <T>(schema: Schema<T>, input: unknown): LiveVerdict<T> => {
  const result = validate(schema, input);
  if (result.ok) return result;
  const [{ message, path }] = result.issues;
  return malformed([[path].flat().join("."), message].filter(Boolean).join(": "));
};

const editOf: ProseUse["edit"] = (was, { edit: asked, random }) => {
  const ops = checked(DocOpsSchema, asked);
  if (!ops.ok) return ops;
  const result = edit(was, { ops: ops.value, random });
  if ("refusal" in result) return { ok: false, refusal: result.refusal };
  const { transform, text, notices } = result;
  return { ok: true, value: { now: transform.doc, write: (yjs) => { editWritten(yjs, transform); }, answer: { text, notices } } };
};

const readOf: ProseUse["read"] = (now, asked) => {
  const view = checked(DocViewSchema, asked);
  if (!view.ok) return view;
  const result = read(now, view.value);
  return "refusal" in result ? { ok: false, refusal: result.refusal } : { ok: true, value: result };
};

/** The model of a document: Yjs updates, checked and repaired, which an agent edits and reads as Markdown. */
export const proseModel: LiveModel = proseOf({ strayIn: strayInDocument, edit: editOf, read: readOf });
