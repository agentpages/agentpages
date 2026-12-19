import { DocReadingSchema } from "@agentpages/protocol";
import { read } from "../read/read.js";
import { checked } from "./checked.js";
import { verdictOf } from "./editing.js";
import { documentIn, folded } from "./fold.js";
import type { ProseUse } from "./live.js";

/** What an agent asked to see of a document. */
export const readOf: ProseUse["read"] = (now, { view: asked, parts }) => {
  const reading = checked(DocReadingSchema, asked);
  if (!reading.ok) return reading;
  const { view, names, since } = reading.value;
  const result = read(now, view.kind === "since" ? { view, names, since: documentIn(folded(since ?? parts)) } : { view, names });
  return verdictOf(result, (shown) => shown);
};
