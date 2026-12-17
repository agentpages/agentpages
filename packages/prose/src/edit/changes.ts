import type { Node } from "prosemirror-model";
import { refusalNamed } from "../markdown/naming.js";
import { namingIn } from "../model/ids.js";
import { orRefusal } from "../model/refusal.js";
import { unproposable } from "../review/edits.js";
import { checkSuggestion, isDecision } from "../review/guards.js";
import { clashOf } from "./apply.js";
import { allMade, type Changes, DECIDED } from "./made.js";
import { opChangeOf } from "./op.js";
import type { Edits } from "./types.js";

const changesOf = (doc: Node, { ops, random, names }: Edits): Changes => {
  const naming = namingIn(doc, random);
  return allMade(ops.map((op) =>
    orRefusal(() => {
      if (!isDecision(op)) return opChangeOf(doc, { op, names, naming });
      checkSuggestion(doc, op.suggestion);
      return DECIDED;
    }),
  ));
};

/** What every op does to a document, or why those that cannot be done, or not together, cannot. */
export const changesFor = (doc: Node, edits: Edits): Changes => {
  const changes = unproposable(edits) ?? changesOf(doc, edits);
  if ("refusal" in changes) return { refusal: refusalNamed(changes.refusal, edits.names) };
  const refusal = clashOf(changes);
  return refusal === undefined ? changes : { refusal };
};
