import { FOOTNOTE_LETTER, freshId } from "@agentpages/prose";
import { NodeSelection, TextSelection, type Transaction } from "prosemirror-state";
import { depthOf, isParagraph, selectedBlock } from "../schema/blocks.js";
import { schema } from "../schema/schema.js";
import type { Edit } from "./edits.js";

const { textblock, divider, contents } = schema.nodes;

/** Puts a block after that of the caret, or in its place when that is empty. */
const putBlock = (edit: Transaction, type: typeof divider): Transaction => {
  const { selection } = edit;
  const block = selectedBlock(edit);
  const isBlank = isParagraph(block) && block.content.size === 0;
  const pos = isBlank ? selection.$from.before(1) : selection.$from.after(1);
  edit.insert(pos, type.create({ depth: depthOf(block) }));
  if (edit.doc.nodeAt(pos + 1) === null) edit.insert(pos + 1, textblock.create({ depth: depthOf(block) }));
  return edit.setSelection(TextSelection.near(edit.doc.resolve(pos + 1)));
};

/** Inserts a block that has no text, and puts the caret after it. An empty paragraph gives way to it. */
const insertBlock =
  (type: typeof divider): Edit =>
  ({ tr: edit, selection }) =>
    selection instanceof NodeSelection ? undefined : putBlock(edit, type);

export const insertDivider: Edit = insertBlock(divider);

export const insertContents: Edit = insertBlock(contents);

/** Inserts a footnote at the caret, and goes to where it is written: the end of the document. */
export const insertFootnote =
  (random: () => number): Edit =>
  ({ tr: edit, doc, selection: { $from, to } }) => {
    const id = freshId(new Set(doc.children.map(({ attrs }): unknown => attrs.id)), random);
    edit.insert(to, schema.text(FOOTNOTE_LETTER, [schema.mark("footnote", { note: id })]));
    const end = edit.doc.content.size;
    edit.insert(end, textblock.create({ kind: "footnote", id }));
    return $from.parent.isTextblock ? edit.setSelection(TextSelection.create(edit.doc, end + 1)) : undefined;
  };
