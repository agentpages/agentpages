import { proseModel } from "@agentpages/prose";
import { NAMES } from "./prose.ts";
import { type Kept, MAX_UPDATE_BYTES, save, worked } from "./prose-live.ts";

const ANN = { id: "v-ann", name: "Ann" };

/** Begins a thread of Ann on an anchor of a document. Returns what the edit answers. */
export const commentedOn = (document: Kept, [thread, anchor]: [string, unknown]): unknown => {
  const { change, answer } = worked(proseModel.edit(document, { by: ANN, maxUpdateBytes: MAX_UPDATE_BYTES, edit: { thread, anchor, names: NAMES } }));
  save(document, change);
  return answer;
};

/** The words that carry each thread of a document. */
export const threadsOf = (document: Kept): unknown => worked({ ok: true, value: proseModel.anchors(document, NAMES) });
