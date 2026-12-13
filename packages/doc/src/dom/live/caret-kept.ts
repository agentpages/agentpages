import { hasMarker, lettersIn, startOf } from "@agentpages/prose";
import type { Node, ResolvedPos } from "prosemirror-model";
import { type EditorState, type Selection, TextSelection, type Transaction } from "prosemirror-state";
import * as Y from "yjs";

/** What a change did to the text and its markers. */
export type Events = readonly Y.YEvent<Y.AbstractType<unknown>>[];

type Delta = Events[number]["delta"];

/** What a caret stands by: the place of the letter before it, or the id of the block it starts. */
export type CaretAnchor = { place: number } | { id: string };

const deltaOf = (events: Events): Delta => events.find(({ target }) => target instanceof Y.Text)?.delta ?? [];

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

const markerOf = (node: Node): number => Number(hasMarker(node));

/** The place of the text that a position of an editor's document is at. The marker of a block of text comes after its letters, and that of a part of a table before what it holds. */
const placeOf = ($pos: ResolvedPos): number => {
  const holders = Array.from({ length: $pos.depth }, (_, depth) => $pos.node(depth));
  const before = holders.flatMap((node, depth) => node.children.slice(0, $pos.index(depth)));
  return startOf(before) + holders.slice(1).filter(hasMarker).length + $pos.parentOffset;
};

/** Where an anchor stands after a change of the text, or null when what it stood by is gone. */
export const advanced = (anchor: CaretAnchor | null, events: Events): CaretAnchor | null => {
  if (anchor === null || "id" in anchor) return anchor;
  const place = endAfter(deltaOf(events), anchor.place);
  return place === null ? null : { place };
};

const cursorAnchor = ($cursor: ResolvedPos): CaretAnchor | null => {
  if ($cursor.parentOffset > 0) return { place: placeOf($cursor) };
  const id: unknown = $cursor.parent.attrs.id;
  return typeof id === "string" && id !== "" ? { id } : null;
};

/** What the caret of an editor stands by, or null when the selection is not a caret. */
export const anchorOf = ({ selection }: EditorState): CaretAnchor | null =>
  selection instanceof TextSelection && selection.$cursor !== null ? cursorAnchor(selection.$cursor) : null;

/** The position behind the letter that ends at a place of the text, counted from where a node holds its first block. */
const behind = (held: Node, [place, pos]: [number, number]): number => {
  let [start, at] = [0, pos];
  for (const node of held.children) {
    const end = start + startOf([node]);
    if (place <= end - markerOf(node)) return node.isTextblock ? at + 1 + place - start : behind(node, [place - start - markerOf(node), at + 1]);
    start = end;
    at += node.nodeSize;
  }
  return at;
};

/** The position at the start of the textblock with an id, or null when no such block is in the document. */
const startOfId = (doc: Node, id: string): number | null => {
  let found: number | null = null;
  doc.descendants((block, pos) => {
    if (block.isTextblock && block.attrs.id === id) found = pos + 1;
    return found === null && !block.isTextblock;
  });
  return found;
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
  if (!(near instanceof TextSelection) || near.$cursor === null) return near;
  const { $cursor } = near;
  return TextSelection.create(doc, $cursor.start() + onLetter($cursor.parent.textContent, $cursor.parentOffset));
};

const keptPos = (edit: Transaction, [anchor, pos]: [CaretAnchor | null, number]): number => {
  if (anchor === null) return edit.mapping.map(pos, -1);
  return "place" in anchor ? behind(edit.doc, [anchor.place, 0]) : (startOfId(edit.doc, anchor.id) ?? edit.mapping.map(pos, -1));
};

/** Keeps the caret behind the letter it stood behind, or at the start of its block, when others write. What a person undoes themselves takes it along. */
export const caretKept = (edit: Transaction, [state, anchor, events]: [EditorState, CaretAnchor | null, Events]): Transaction => {
  const { selection, storedMarks } = state;
  if (!(selection instanceof TextSelection) || selection.$cursor === null || events.some(({ transaction }) => transaction.local)) return edit;
  const next = edit.setSelection(snapped(edit.doc, keptPos(edit, [anchor, selection.$cursor.pos])));
  return storedMarks === null ? next : next.setStoredMarks(storedMarks);
};
