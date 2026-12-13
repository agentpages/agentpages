import { startOf } from "@agentpages/prose";
import type { Node, ResolvedPos } from "prosemirror-model";
import { type EditorState, TextSelection, type Transaction } from "prosemirror-state";
import * as Y from "yjs";

/** What a change did to the text and its markers. */
export type Events = readonly Y.YEvent<Y.AbstractType<unknown>>[];

type Delta = Events[number]["delta"];

/** Where the letter before a place of the text ends after a change, or null when the change deleted it. */
const endAfter = (delta: Delta, place: number): number | null => {
  let [was, now] = [0, 0];
  for (const { retain = 0, insert = "", delete: gone = 0 } of delta) {
    if (place <= was + retain) break;
    if (place <= was + retain + gone) return null;
    was += retain + gone;
    now += retain + (typeof insert === "string" ? insert.length : 1);
  }
  return now + place - was;
};

/** The position behind the letter of an editor's document that ends at a place of the text. */
const behind = (doc: Node, place: number): number => {
  let [start, pos] = [0, 1];
  for (const block of doc.children) {
    const end = start + startOf([block]);
    if (place <= end) break;
    start = end;
    pos += block.nodeSize;
  }
  return pos + place - start;
};

/** The end of the letter before a caret after a change of the text, or null for a caret that no letter is before, or none any more. */
const letterKept = (delta: Delta, $cursor: ResolvedPos): number | null =>
  $cursor.parentOffset === 0 ? null : endAfter(delta, startOf($cursor.doc.children.slice(0, $cursor.index(0))) + $cursor.parentOffset);

/** Keeps the caret behind the letter it stood behind when others write where it is. What a person undoes themselves takes it along. */
export const caretKept = (edit: Transaction, [{ selection }, events]: [EditorState, Events]): Transaction => {
  if (!(selection instanceof TextSelection) || selection.$cursor === null || events.some(({ transaction }) => transaction.local)) return edit;
  const { $cursor } = selection;
  const place = letterKept(events.find(({ target }) => target instanceof Y.Text)?.delta ?? [], $cursor);
  return edit.setSelection(TextSelection.near(edit.doc.resolve(place === null ? edit.mapping.map($cursor.pos, -1) : behind(edit.doc, place))));
};
