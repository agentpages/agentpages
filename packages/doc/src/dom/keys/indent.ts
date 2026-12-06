import type { Command, EditorState } from "prosemirror-state";
import { type Row, rowsOf } from "../../model/outline.js";
import { place } from "../../model/settle.js";
import { selectedBlock } from "../blocks.js";

interface Selected {
  /** The blocks of the selection, and those nested under the last one. */
  blocks: Row[];
  /** The block before them. */
  previous: Row | undefined;
}

const selectedIn = ({ doc, selection: { $from, $to } }: EditorState): Selected => {
  const rows = rowsOf(doc);
  const [from, to] = [$from.index(0), $to.indexAfter(0)];
  const lastDepth = Number(doc.child(to - 1).attrs.depth);
  const end = rows.findIndex(({ depth }, at) => at >= to && depth <= lastDepth);
  return { blocks: rows.slice(from, end === -1 ? rows.length : end), previous: rows[from - 1] };
};

const canDeepen = ({ blocks: [first, ...rest], previous }: Selected, maxTreeDepth: number): boolean =>
  first !== undefined && previous !== undefined && first.depth <= previous.depth && [first, ...rest].every(({ depth }) => depth < maxTreeDepth);

const moved = ({ blocks }: Selected, by: number): Row[] =>
  blocks.map((row) => ({ ...row, depth: Math.max(0, row.depth + by) }));

/** Nests the selected blocks under the one before them. In code it indents the code. */
export const indent =
  (maxTreeDepth: number): Command =>
  (state, dispatch) => {
    const { tr } = state;
    const selected = selectedIn(state);
    if (selectedBlock(state).type.spec.code === true) tr.insertText("\t");
    else if (canDeepen(selected, maxTreeDepth)) place(tr, moved(selected, 1));
    dispatch?.(tr);
    return true;
  };

/** Takes the selected blocks out of the one they are nested under. */
export const outdent: Command = (state, dispatch) => {
  const { tr } = state;
  place(tr, moved(selectedIn(state), -1));
  dispatch?.(tr);
  return true;
};
