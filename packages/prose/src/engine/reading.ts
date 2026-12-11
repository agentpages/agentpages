import { DocReadingSchema, type LiveModel } from "@agentpages/protocol";
import { read } from "../read/read.js";
import { checked } from "./checked.js";
import { documentIn, folded } from "./fold.js";

/** What an agent asked to see of a document. */
export const readOf: LiveModel["read"] = ({ parts }, asked) => {
  const reading = checked(DocReadingSchema, asked);
  if (!reading.ok) return reading;
  const { view, names, since = [] } = reading.value;
  const doc = documentIn(folded(parts));
  const result = read(doc, view.kind === "since" ? { view, names, since: documentIn(folded(since)) } : { view, names });
  return "refusal" in result ? { ok: false, refusal: result.refusal } : { ok: true, value: result };
};
