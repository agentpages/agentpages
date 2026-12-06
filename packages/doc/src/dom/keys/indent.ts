import type { EditorState } from "prosemirror-state";
import { type Row, rowsOf } from "../../model/outline.js";
import { place } from "../../model/settle.js";
import { depthOf, selectedBlock } from "../blocks.js";
import type { Edit } from "./edits.js";

/** The blocks of the selection, and those nested under the last one. */
const selectedIn = ({ doc, selection: { $from, $to } }: EditorState): Row[] => {
  const rows = rowsOf(doc);
  const to = $to.indexAfter(0);
  const lastDepth = depthOf(doc.child(to - 1));
  const end = rows.findIndex(({ depth }, at) => at >= to && depth <= lastDepth);
  return rows.slice($from.index(0), end === -1 ? rows.length : end);
};

const moved = (rows: Row[], by: number): Row[] => rows.map((row) => ({ ...row, depth: Math.max(0, row.depth + by) }));

const canGoUnderPrevious = (state: EditorState): boolean => {
  const previous = state.doc.maybeChild(state.selection.$from.index(0) - 1);
  return previous !== null && depthOf(selectedBlock(state)) <= depthOf(previous);
};

/** Nests the selected blocks under the one before them. In code it indents the code. */
export const indent =
  (maxTreeDepth: number): Edit =>
  (state) => {
    const { tr } = state;
    const blocks = selectedIn(state);
    if (selectedBlock(state).type.spec.code === true) tr.insertText("\t");
    else if (canGoUnderPrevious(state) && blocks.every(({ depth }) => depth < maxTreeDepth)) place(tr, moved(blocks, 1));
    return tr;
  };

/** Takes the selected blocks out of the one they are nested under. */
export const outdent: Edit = (state) => {
  const { tr } = state;
  place(tr, moved(selectedIn(state), -1));
  return tr;
};
