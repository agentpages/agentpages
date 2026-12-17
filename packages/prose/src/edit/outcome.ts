import type { Transform } from "prosemirror-transform";
import { freshId } from "../model/ids.js";
import { decided } from "../review/decide.js";
import { isDecision } from "../review/guards.js";
import { suggestionsIn } from "../review/marks.js";
import { proposed } from "../review/propose.js";
import { settled } from "../review/settle.js";
import { complete } from "./complete.js";
import type { Edits, EditSays } from "./types.js";

/** What an edit is in a document: a suggestion of its author, or what it does and decides. */
interface Outcome {
  transform: Transform;
  says: EditSays;
  told: string[];
}

const suggested = (plain: Transform, { by, random }: Edits): Outcome => {
  const s = freshId(new Set(suggestionsIn(plain.before).keys()), random);
  const { edit } = proposed(plain, { s, ...by });
  complete(edit, random);
  return { transform: edit, says: "letters", told: [`This is suggestion ${s}: people accept or reject it.`] };
};

const done = (plain: Transform, { ops, random }: Edits): Outcome => {
  settled(plain);
  const decisions = ops.filter(isDecision);
  for (const { op, suggestion } of decisions) decided(plain, { suggestion, accept: op === "accept" });
  if (decisions.length > 0) complete(plain, random);
  return { transform: plain, says: decisions.length > 0 ? "decision" : "words", told: [] };
};

/** What ops that are done are of an edit: decisions come after every other, and a suggestion is only proposed. */
export const outcomeOf = (plain: Transform, edits: Edits): Outcome => (edits.suggest === true ? suggested(plain, edits) : done(plain, edits));
