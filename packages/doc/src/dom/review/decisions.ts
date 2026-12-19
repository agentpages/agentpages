import { becomingOf, coversIn, decided as decidedIn, type Decision, isSuggesting, suggestionsIn } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { type EditorState, NodeSelection, type Transaction } from "prosemirror-state";
import { cellsFollowed } from "../tables/selected.js";
import { REVIEW } from "./state.js";

/** A suggestion as a card shows it: its id, what it proposes here, who made it and what they named themselves, or "Someone". */
export interface Suggestion {
  s: string;
  kind: string;
  by: string;
  name: string;
  /** What a block would have, when it would be something else. */
  to: Record<string, unknown>;
}

const suggestionsOn = (node: Node | null): Suggestion[] =>
  (node === null ? [] : coversIn(node))
    .filter(isSuggesting)
    .map((cover) => {
      const { kind, fields: { s, by, name } } = cover;
      return { s: String(s), kind, by: String(by), name: typeof name === "string" ? name : "Someone", to: Object.fromEntries(becomingOf(cover)) };
    });

/** The suggestion at the caret: of the letters beside it, or of the closest thing it is in. Or the one of a selected block. */
export const suggestionAt = ({ selection }: EditorState): Suggestion | undefined => {
  const { $head } = selection;
  const around = Array.from({ length: $head.depth }, (_, at) => $head.node($head.depth - at));
  const nodes = selection instanceof NodeSelection ? [selection.node] : [$head.nodeAfter, $head.nodeBefore, ...around];
  return nodes.flatMap(suggestionsOn)[0];
};

/** How many suggestions a document has. */
export const countOf = (doc: Node): number => suggestionsIn(doc).size;

/** Accepts or rejects a suggestion, or all of them, as the person's own edit. */
export const decided = (state: EditorState, decision: Decision): Transaction => {
  const edit = state.tr.setMeta(REVIEW, {});
  decidedIn(edit, decision);
  return cellsFollowed(edit, state);
};
