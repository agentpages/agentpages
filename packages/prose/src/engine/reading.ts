import { DocReadingSchema, type LiveModel } from "@agentpages/protocol";
import { read } from "../read/read.js";
import { readIn } from "./cache.js";
import { checked } from "./checked.js";
import { verdictOf } from "./editing.js";
import { documentIn, folded } from "./fold.js";

/** What an agent asked to see of a document. */
export const readOf: LiveModel["read"] = (document, asked) => {
  const reading = checked(DocReadingSchema, asked);
  if (!reading.ok) return reading;
  const { view, names, since } = reading.value;
  const result = read(readIn(document), view.kind === "since" ? { view, names, since: documentIn(folded(since ?? document.parts)) } : { view, names });
  return verdictOf(result, (shown) => shown);
};
