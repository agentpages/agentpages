import { hasMarker, startOf } from "@agentpages/prose";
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

const markerOf = (node: Node): number => Number(hasMarker(node));

/** The place of the text that a position of an editor's document is at. The marker of a block of text comes after its letters, and that of a part of a table before what it holds. */
const placeOf = ($pos: ResolvedPos): number => {
  const holders = Array.from({ length: $pos.depth }, (_, depth) => $pos.node(depth));
  const before = holders.flatMap((node, depth) => node.children.slice(0, $pos.index(depth)));
  return startOf(before) + holders.slice(1).filter(hasMarker).length + $pos.parentOffset;
};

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

/** The end of the letter before a caret after a change of the text, or null for a caret that no letter is before, or none any more. */
const letterKept = (delta: Delta, $cursor: ResolvedPos): number | null => ($cursor.parentOffset === 0 ? null : endAfter(delta, placeOf($cursor)));

/** Keeps the caret behind the letter it stood behind when others write where it is. What a person undoes themselves takes it along. */
export const caretKept = (edit: Transaction, [{ selection }, events]: [EditorState, Events]): Transaction => {
  if (!(selection instanceof TextSelection) || selection.$cursor === null || events.some(({ transaction }) => transaction.local)) return edit;
  const { $cursor } = selection;
  const place = letterKept(events.find(({ target }) => target instanceof Y.Text)?.delta ?? [], $cursor);
  return edit.setSelection(TextSelection.near(edit.doc.resolve(place === null ? edit.mapping.map($cursor.pos, -1) : behind(edit.doc, [place, 0]))));
};
