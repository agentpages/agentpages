import { DocChangeSchema, type LiveEdited, type LiveModel, type LiveVerdict } from "@agentpages/protocol";
import type { ProseRefusal } from "../model/refusal.js";
import { changing, type Made, readIn } from "./cache.js";
import { asked as changeOf } from "./changes.js";
import { checked } from "./checked.js";
import { randomIn, recorded, writing } from "./fold.js";
import { decisionTooLarge, tooLargeFor } from "./large.js";
import { editWritten } from "./making.js";

const refusedWith = (refusal: ProseRefusal): LiveVerdict<never> => ({ ok: false, refusal });

/** What an agent changes of a document, or the thread that someone starts on it. */
export const editOf: LiveModel["edit"] = (document, { edit: asked, by, maxUpdateBytes }) => {
  const change = checked(DocChangeSchema, asked);
  if (!change.ok) return change;
  const was = readIn(document);
  return changing(document, (yjs): [Made, LiveVerdict<LiveEdited>] => {
    const result = changeOf(yjs, { doc: was, change: change.value, by, random: randomIn(yjs, document) });
    if ("refusal" in result) return [null, refusedWith(result.refusal)];
    const { transform, says, answer, files } = result;
    const tooLarge = tooLargeFor(maxUpdateBytes, [was, transform.doc]);
    if (tooLarge !== undefined) return [null, refusedWith(tooLarge)];
    const done = recorded(yjs);
    writing(yjs, [document, () => { editWritten(yjs, { transform, says }); }]);
    const made = done();
    if (says === "decision" && made !== null && made.update.length > maxUpdateBytes) return [undefined, refusedWith(decisionTooLarge(maxUpdateBytes))];
    return [made, { ok: true, value: { change: made, answer, files } }];
  });
};
