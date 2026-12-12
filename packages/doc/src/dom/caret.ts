import type { Node } from "prosemirror-model";
import { EditorState, Selection, TextSelection, type Transaction } from "prosemirror-state";

/** Where the person is: a block, by its id, and how far into it. */
export interface Caret {
  id: unknown;
  offset: number;
}

export const caretIn = ({ selection: { $head } }: Pick<EditorState, "selection">): Caret => ({ id: $head.parent.isTextblock ? $head.parent.attrs.id : undefined, offset: $head.parentOffset });

/** The block of text of an id, in a table or not, and the position right before it. */
const blockOf = (doc: Node, id: unknown): { block: Node; pos: number } | undefined => {
  let found: { block: Node; pos: number } | undefined;
  doc.descendants((block, pos) => {
    if (block.isTextblock && typeof id === "string" && block.attrs.id === id) found = { block, pos };
    return !block.isTextblock;
  });
  return found;
};

const placeIn = (doc: Node, { id, offset }: Caret): Selection => {
  const found = blockOf(doc, id);
  return found === undefined ? Selection.atStart(doc) : TextSelection.create(doc, found.pos + 1 + Math.min(offset, found.block.content.size));
};

/** Lets the caret go with its block when others move that: the block is all there, and the caret is in another one. */
export const followed = (edit: Transaction, was: EditorState): Transaction => {
  const caret = caretIn(was);
  const found = blockOf(edit.doc, caret.id);
  const isMoved = found !== undefined && caretIn(edit).id !== caret.id && found.block.textContent === blockOf(was.doc, caret.id)?.block.textContent;
  return isMoved ? edit.setSelection(placeIn(edit.doc, caret)) : edit;
};

/** Puts the caret where it was in another copy of the document. */
export const placeCaret = ({ doc, tr }: EditorState, caret: Caret): Transaction => tr.setSelection(placeIn(doc, caret));
