import { DocReadingSchema } from "@agentpages/protocol";
import { read } from "../read/read.js";
import { checked } from "./checked.js";
import { documentIn, folded } from "./fold.js";
import type { ProseUse } from "./live.js";

/** What an agent asked to see of a document. */
export const readOf: ProseUse["read"] = (now, { view: asked, parts }) => {
  const reading = checked(DocReadingSchema, asked);
  if (!reading.ok) return reading;
  const { view, names, since } = reading.value;
  const result = read(now, view.kind === "since" ? { view, names, since: documentIn(folded(since ?? parts)) } : { view, names });
  return "refusal" in result ? { ok: false, refusal: result.refusal } : { ok: true, value: result };
};
