import { DocChangeSchema, type LiveVerdict } from "@agentpages/protocol";
import { canDecide } from "../model/decision.js";
import type { ProseRefusal } from "../model/refusal.js";
import { asked as changeOf } from "./changes.js";
import { checked } from "./checked.js";
import { textOf } from "./fold.js";
import { decisionTooLarge } from "./large.js";
import type { ProseUse } from "./live.js";
import { editWritten } from "./making.js";

const refusedWith = (refusal: ProseRefusal): LiveVerdict<never> => ({ ok: false, refusal });

/** What a result makes, as a verdict, or the refusal it is. */
export const verdictOf = <T extends object, U>(result: T | { refusal: ProseRefusal }, make: (made: T) => U): LiveVerdict<U> =>
  "refusal" in result ? refusedWith(result.refusal) : { ok: true, value: make(result) };

/** What an agent changes of a document, or the thread that someone starts on it. */
export const editOf: ProseUse["edit"] = (was, { edit: asked, by, yjs, random, maxUpdateBytes }) => {
  const change = checked(DocChangeSchema, asked);
  if (!change.ok) return change;
  const result = changeOf(yjs, { doc: was, change: change.value, by, random });
  if ("refusal" in result) return refusedWith(result.refusal);
  const { transform, says, answer, files } = result;
  if (says === "decision" && !canDecide(textOf(yjs), [[transform], maxUpdateBytes])) return refusedWith(decisionTooLarge(maxUpdateBytes));
  return { ok: true, value: { now: transform.doc, write: (written) => { editWritten(written, { transform, says }); }, answer, files } };
};
