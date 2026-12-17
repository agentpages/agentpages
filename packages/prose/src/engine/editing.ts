import { DocEditingSchema, type LiveEdited, type LiveModel, type LiveVerdict } from "@agentpages/protocol";
import { edit } from "../edit/edit.js";
import { changing, type Made, readIn } from "./cache.js";
import { checked } from "./checked.js";
import { editWritten } from "./edited.js";
import { recorded } from "./fold.js";
import { tooLargeFor } from "./large.js";
import { randomIn, writing } from "./repair.js";

/** What an agent changes of a document. */
export const editOf: LiveModel["edit"] = (document, { edit: asked, maxUpdateBytes }) => {
  const editing = checked(DocEditingSchema, asked);
  if (!editing.ok) return editing;
  const was = readIn(document);
  return changing(document, (yjs): [Made, LiveVerdict<LiveEdited>] => {
    const result = edit(was, { ...editing.value, random: randomIn(yjs, document) });
    if ("refusal" in result) return [null, { ok: false, refusal: result.refusal }];
    const { transform, text, notices, files } = result;
    const tooLarge = tooLargeFor(maxUpdateBytes, [was, transform.doc]);
    if (tooLarge !== undefined) return [null, { ok: false, refusal: tooLarge }];
    const change = recorded(yjs);
    writing(yjs, [document, () => { editWritten(yjs, transform); }]);
    const made = change();
    return [made, { ok: true, value: { change: made, answer: { text, notices }, files } }];
  });
};
