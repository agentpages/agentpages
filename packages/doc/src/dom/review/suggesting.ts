import { type Author, coversIn, freshId, isSuggesting, proposed, type Suggested, settled, suggestionsIn } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { type EditorState, TextSelection, type Transaction } from "prosemirror-state";
import { caretIn, placeCaret } from "../caret.js";
import { isOwn } from "../live/binding.js";
import { cellsFollowed } from "../tables/selected.js";
import { REVIEW, reviewOf } from "./state.js";

/** The suggestion of the author's that a change is next to, so that what they do in a row is one. */
const nextTo = (doc: Node, { at, author }: { at: number; author: Author }): string | undefined => {
  const $at = doc.resolve(at);
  const mine = [$at.nodeBefore, $at.nodeAfter, $at.parent]
    .flatMap((node) => (node === null ? [] : coversIn(node)))
    .find((cover) => isSuggesting(cover) && cover.fields.by === author.id);
  return mine === undefined ? undefined : String(mine.fields.s);
};

/** Where the person's caret goes: before what they struck out when they went back, and after it when they went on. */
const placed = (edit: Transaction, { asked, was, placeOf }: { asked: Transaction; was: EditorState } & Pick<Suggested, "placeOf">): Transaction => {
  const { selection } = asked;
  if (!(selection instanceof TextSelection)) return cellsFollowed(edit, was);
  if (placeOf === undefined) return placeCaret({ doc: edit.doc, tr: edit }, caretIn(asked));
  const side = selection.head < was.selection.head ? -1 : 1;
  return edit.setSelection(TextSelection.create(edit.doc, placeOf(selection.anchor, side), placeOf(selection.head, side)));
};

/** Makes what a person does while they suggest a suggestion of theirs: what they remove stays, and is said to go. */
const suggested = (was: EditorState, { asked, author, random }: { asked: Transaction; author: Author; random: () => number }): Transaction => {
  const s = nextTo(was.doc, { at: was.selection.from, author }) ?? freshId(new Set(suggestionsIn(was.doc).keys()), random);
  const { edit: made, placeOf } = proposed(asked, { by: { s, ...author }, random });
  const edit = was.tr;
  for (const step of made.steps) edit.step(step);
  return placed(edit, { asked, was, ...(placeOf && { placeOf }) });
};

/**
 * What an editor does of what a person asked for. While they suggest, that is a suggestion. Else it is what they asked,
 * with the threads and the suggestions still on their words.
 */
export const reviewed = (was: EditorState, { asked, random }: { asked: Transaction; random: () => number }): Transaction => {
  if (!isOwn(asked) || asked.getMeta(REVIEW) !== undefined) return asked;
  const { suggesting, author } = reviewOf(was);
  if (suggesting && author !== undefined) return suggested(was, { asked, author, random });
  const { storedMarks } = asked;
  settled(asked);
  return storedMarks === null ? asked : asked.setStoredMarks(storedMarks);
};
