import { DocEditingSchema } from "@agentpages/protocol";
import { edit } from "../edit/edit.js";
import { checked } from "./checked.js";
import { editWritten } from "./edited.js";
import type { ProseUse } from "./live.js";

/** What an agent changes of a document. */
export const editOf: ProseUse["edit"] = (was, { edit: asked, random }) => {
  const editing = checked(DocEditingSchema, asked);
  if (!editing.ok) return editing;
  const result = edit(was, { ...editing.value, random });
  if ("refusal" in result) return { ok: false, refusal: result.refusal };
  const { transform, text, notices, files } = result;
  return { ok: true, value: { now: transform.doc, write: (yjs) => { editWritten(yjs, transform); }, answer: { text, notices }, files } };
};
