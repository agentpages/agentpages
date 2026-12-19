import type { Node } from "prosemirror-model";
import { type ProseRefusal, Refused } from "../model/refusal.js";
import { reviewRefusal } from "../review/edits.js";
import type { OpChange } from "./change.js";
import type { Edits } from "./types.js";
import { visualRefusal } from "./visuals.js";

/** An edit that could be made: its changes, what they ask the document to be, and what it would be. */
interface Planned {
  edits: Edits;
  changes: readonly OpChange[];
  asked: Node;
  made: Node;
}

/** Why an edit that could be made is not. */
export const refusalFor = (doc: Node, { edits, changes, asked, made }: Planned): ProseRefusal | undefined => {
  const { suggest = false } = edits;
  const refusal = visualRefusal(doc, { now: asked, suggest }) ?? reviewRefusal(doc, { ...edits, changes, now: suggest ? made : asked });
  if (refusal !== undefined || !made.eq(doc)) return refusal;
  return new Refused("no_change", { message: "This changes nothing: the document says already what you send. If that is what you want, it is done." }).refusal;
};
