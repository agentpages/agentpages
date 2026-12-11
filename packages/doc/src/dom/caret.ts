import { EditorState, Selection, TextSelection, type Transaction } from "prosemirror-state";

/** Where the person is: a block, by its id, and how far into it. */
export interface Caret {
  id: unknown;
  offset: number;
}

export const caretIn = ({ selection: { $head } }: EditorState): Caret => ({ id: $head.depth === 0 ? undefined : $head.node(1).attrs.id, offset: $head.parentOffset });

/** Puts the caret where it was in another copy of the document. */
export const placeCaret = ({ doc, tr }: EditorState, { id, offset }: Caret): Transaction => {
  let place = Selection.atStart(doc);
  doc.forEach((block, pos) => {
    if (id !== null && block.attrs.id === id && block.isTextblock) place = TextSelection.create(doc, pos + 1 + Math.min(offset, block.content.size));
  });
  return tr.setSelection(place);
};
