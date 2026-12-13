import { lettersIn, startOf } from "@agentpages/prose";
import type { Node, ResolvedPos } from "prosemirror-model";
import { type EditorState, type Selection, TextSelection, type Transaction } from "prosemirror-state";
import * as Y from "yjs";

/** What a change did to the text and its markers. */
export type Events = readonly Y.YEvent<Y.AbstractType<unknown>>[];

type Delta = Events[number]["delta"];

/** What a caret stands by: the place of the letter before it, or the id of the block it starts. */
export type Anchor = { place: number } | { id: string };

/** Where the letter before a place of the text ends after a change, or null when the change deleted it. */
const endAfter = (delta: Delta, place: number): number | null => {
  let [was, now] = [0, 0];
  for (const { retain = 0, insert = "", delete: gone = 0 } of delta) {
    was += retain;
    now += retain;
    if (place <= was) break;
    was += gone;
    if (place <= was) return null;
    now += typeof insert === "string" ? insert.length : 1;
  }
  return now + place - was;
};

/** Where an anchor stands after a change of the text, or null when what it stood by is gone. */
export const advanced = (anchor: Anchor | null, events: Events): Anchor | null => {
  if (anchor === null || "id" in anchor) return anchor;
  const textEvent = events.find(({ target }) => target instanceof Y.Text);
  if (textEvent === undefined) return anchor;
  const place = endAfter(textEvent.delta, anchor.place);
  return place === null ? null : { place };
};

const cursorAnchor = ($cursor: ResolvedPos): Anchor =>
  $cursor.parentOffset > 0
    ? { place: startOf($cursor.doc.children.slice(0, $cursor.index(0))) + $cursor.parentOffset }
    : { id: String($cursor.parent.attrs.id) };

/** What the caret of an editor stands by, or null when the selection is not a caret. */
export const anchorOf = ({ selection }: EditorState): Anchor | null =>
  selection instanceof TextSelection && selection.$cursor !== null ? cursorAnchor(selection.$cursor) : null;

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

/** The position at the start of the textblock with an id, or null when no such block is in the document. */
const startOfId = (doc: Node, id: string): number | null => {
  let pos = 0;
  for (const block of doc.children) {
    if (block.isTextblock && block.attrs.id === id) return pos + 1;
    pos += block.nodeSize;
  }
  return null;
};

/** The offset of the end of the letter at an offset, or the offset itself when it is already between letters. */
const onLetter = (text: string, at: number): number => {
  let end = 0;
  for (const letter of lettersIn(text)) {
    if (end >= at) break;
    end += letter.length;
  }
  return end;
};

const snapped = (doc: Node, pos: number): Selection => {
  const near = TextSelection.near(doc.resolve(pos));
  if (!(near instanceof TextSelection)) return near;
  const { $from } = near;
  return TextSelection.create(doc, $from.start() + onLetter($from.parent.textContent, $from.parentOffset));
};

const anchorPos = (doc: Node, anchor: Anchor | null): number | null => {
  if (anchor === null) return null;
  return "place" in anchor ? behind(doc, anchor.place) : startOfId(doc, anchor.id);
};

/** Keeps the caret behind the letter it stood behind, or at the start of its block, when others write. */
export const caretKept = (edit: Transaction, [{ selection, storedMarks }, anchor]: [EditorState, Anchor | null]): Transaction => {
  if (!(selection instanceof TextSelection) || selection.$cursor === null) return edit;
  return edit.setSelection(snapped(edit.doc, anchorPos(edit.doc, anchor) ?? edit.mapping.map(selection.$cursor.pos, -1))).setStoredMarks(storedMarks);
};
