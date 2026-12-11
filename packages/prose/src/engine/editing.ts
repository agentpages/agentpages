import { DocEditingSchema, type LiveModel } from "@agentpages/protocol";
import { edit } from "../edit/edit.js";
import { checked } from "./checked.js";
import { documentIn, folded, recorded } from "./fold.js";
import { randomIn, writing } from "./repair.js";
import { written } from "./write.js";

/** The document after an agent's edit. */
export const editOf: LiveModel["edit"] = (document, asked) => {
  const editing = checked(DocEditingSchema, asked);
  if (!editing.ok) return editing;
  const yjs = folded(document.parts);
  const was = documentIn(yjs);
  const result = edit(was, { ...editing.value, random: randomIn(yjs, document) });
  if ("refusal" in result) return { ok: false, refusal: result.refusal };
  const { transform, text, notices } = result;
  const change = recorded(yjs);
  writing(yjs, [document, () => { written(yjs, [was, transform.doc]); }]);
  return { ok: true, value: { change: change([]), answer: { text, notices } } };
};

/** The document made what an earlier revision held. */
export const restoreOf: LiveModel["restore"] = (document, earlier) => {
  const yjs = folded(document.parts);
  const change = recorded(yjs);
  const now = documentIn(yjs);
  writing(yjs, [document, () => { written(yjs, [now, documentIn(folded(earlier))]); }]);
  return change([]);
};
