import { proseModel } from "@agentpages/prose";
import { NAMES } from "./prose.ts";
import { type Kept, MAX_UPDATE_BYTES, save, worked } from "./prose-live.ts";
import { ANN } from "./suggested.ts";

/** Begins a thread on an anchor, and returns what the model answered. */
export const commentedOn = (document: Kept, [thread, anchor]: [string, unknown]): unknown => {
  const { change, answer } = worked(proseModel.edit(document, { by: ANN, maxUpdateBytes: MAX_UPDATE_BYTES, edit: { thread, anchor, names: NAMES } }));
  save(document, change);
  return answer;
};

/** The words of each thread of a document. */
export const threadsOf = (document: Kept): unknown => proseModel.anchors(document, NAMES);
