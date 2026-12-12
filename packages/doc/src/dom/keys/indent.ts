import { depthOf, isHolder, MAX_DEPTH } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import { blocksFrom, isCode, type Placed, selectedBlock } from "../schema/blocks.js";
import type { Edit } from "./edits.js";

/** The blocks of the selection, and those in the last one. */
const selectedWholes = ({ doc, selection: { $from, $to } }: EditorState): Placed[] => {
  const end = $to.indexAfter(0);
  const last = doc.child(end - 1);
  const held = doc.children.slice(end).findIndex((node) => !isHolder(last) || depthOf(node) <= depthOf(last));
  return blocksFrom(doc, [$from.index(0), held === -1 ? doc.childCount : end + held]);
};

const moved = (state: EditorState, by: number): Transaction =>
  selectedWholes(state).reduce((edit, { node, pos }) => edit.setNodeAttribute(pos, "depth", Math.min(MAX_DEPTH, Math.max(0, depthOf(node) + by))), state.tr);

const deepestAfter = (block: Node): number => depthOf(block) + Number(isHolder(block));

const canBeDeeper = (state: EditorState): boolean => {
  const previous = state.doc.maybeChild(state.selection.$from.index(0) - 1);
  return previous !== null && depthOf(selectedBlock(state)) < deepestAfter(previous);
};

/** The position of every line of code that the selection touches. */
const linesOf = ({ selection: { $from, from, to } }: EditorState): number[] => {
  const text = $from.parent.textContent;
  const [start, end] = [from - $from.start(), to - $from.start()];
  const first = text.lastIndexOf("\n", start - 1) + 1;
  const later = [...text.slice(0, end).matchAll(/\n/gu)].map(({ index }) => index + 1).filter((at) => at > first);
  return [first, ...later].map((at) => $from.start() + at).toReversed();
};

const isWithinCode = ({ selection: { $from, $to } }: EditorState): boolean => isCode($from.parent) && $from.sameParent($to);

const indentCode = (state: EditorState): Transaction => {
  const { tr, selection } = state;
  return selection.empty ? tr.insertText("\t") : linesOf(state).reduce((edit, pos) => edit.insertText("\t", pos), tr);
};

const outdentCode = (state: EditorState): Transaction =>
  linesOf(state).reduce((edit, pos) => {
    const { parent, parentOffset } = edit.doc.resolve(pos);
    const line = parent.textContent.slice(parentOffset);
    return edit.delete(pos, pos + line.length - line.replace(/^(?:\t| {1,2})/u, "").length);
  }, state.tr);

/** Puts the selected blocks into the one before them. In code it indents the code. */
export const indent: Edit = (state) => {
  if (isWithinCode(state)) return indentCode(state);
  return canBeDeeper(state) ? moved(state, 1) : state.tr;
};

/** Takes the selected blocks out of the one they are in. In code it takes the indent of the code away. */
export const outdent: Edit = (state) => (isWithinCode(state) ? outdentCode(state) : moved(state, -1));
