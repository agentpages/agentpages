import type { Node } from "prosemirror-model";
import type { OpChange } from "../edit/change.js";
import type { Edits } from "../edit/types.js";
import type { ProseRefusal } from "../model/refusal.js";
import { detachedThreads, notProposable, openSuggestion } from "./guards.js";

/** Why ops cannot be one suggestion, when they are to be one. */
export const unproposable = ({ ops, suggest }: Pick<Edits, "ops" | "suggest">): { refusal: ProseRefusal } | undefined => {
  const refusal = suggest === true ? notProposable(ops) : undefined;
  return refusal && { refusal };
};

/** Why an edit may not be made: an op over someone else's suggestion, or one that leaves threads without words. */
export const reviewRefusal = (doc: Node, { ops, changes, by, now }: Edits & { changes: readonly OpChange[]; now: Node }): ProseRefusal | undefined =>
  openSuggestion(doc, { changes, by }) ?? detachedThreads(doc, { now, ops });
