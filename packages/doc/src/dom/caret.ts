import type { Node } from "prosemirror-model";
import { EditorState, Selection, TextSelection, type Transaction } from "prosemirror-state";

/** Where the person is: a block, by its id, and how far into it. */
export interface Caret {
  id: unknown;
  offset: number;
}

export const caretIn = ({ selection: { $head } }: Pick<EditorState, "selection">): Caret => ({ id: $head.depth === 0 ? undefined : $head.node(1).attrs.id, offset: $head.parentOffset });

const placeIn = (doc: Node, { id, offset }: Caret): Selection => {
  let place = Selection.atStart(doc);
  doc.forEach((block, pos) => {
    if (id !== null && block.attrs.id === id && block.isTextblock) place = TextSelection.create(doc, pos + 1 + Math.min(offset, block.content.size));
  });
  return place;
};

const blockOf = ({ doc }: Pick<EditorState, "doc">, id: unknown): Node | undefined => doc.children.find(({ attrs }) => attrs.id === id);

/** Lets the caret go with its block when others move that: the block is all there, and the caret is in another one. */
export const followed = (edit: Transaction, was: EditorState): Transaction => {
  const caret = caretIn(was);
  const block = blockOf(edit, caret.id);
  const isMoved = block !== undefined && caretIn(edit).id !== caret.id && block.textContent === blockOf(was, caret.id)?.textContent;
  return isMoved ? edit.setSelection(placeIn(edit.doc, caret)) : edit;
};

/** Puts the caret where it was in another copy of the document. */
export const placeCaret = ({ doc, tr }: EditorState, caret: Caret): Transaction => tr.setSelection(placeIn(doc, caret));
