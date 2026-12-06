import type { Node, ResolvedPos } from "prosemirror-model";
import { NodeSelection, TextSelection, type Transaction } from "prosemirror-state";
import { parentsIn } from "../../model/outline.js";
import { schema } from "../../model/schema.js";
import { depthOf, emptyBeside, placeOf } from "../blocks.js";
import type { Edit } from "./edits.js";

const { paragraph, quote, "list-item": listItem } = schema.nodes;

/** The empty block that goes before or after another one. Lists and quotes go on. */
const another = (block: Node): Node => {
  const { type, attrs } = block;
  return type === listItem || type === quote ? type.create({ ...attrs, id: "" }) : emptyBeside(block);
};

/** Puts a block at a position and the cursor into it. */
const goOn = (edit: Transaction, { pos, block }: { pos: number; block: Node }): Transaction => {
  edit.insert(pos, block);
  return edit.setSelection(TextSelection.create(edit.doc, pos + 1));
};

/** Starts a block at the end of one. When that has blocks under it, the new one is the first of them. */
const startBlock = (edit: Transaction, $at: ResolvedPos): Transaction => {
  const next = edit.doc.maybeChild($at.index(0) + 1);
  const isInside = next !== null && depthOf(next) > depthOf($at.parent);
  const { type, attrs } = another($at.parent);
  return goOn(edit, { pos: $at.after(), block: type.create({ ...attrs, depth: depthOf($at.parent) + Number(isInside) }) });
};

const split = (edit: Transaction, $at: ResolvedPos): Transaction => {
  if ($at.parentOffset === $at.parent.content.size) return startBlock(edit, $at);
  return $at.parentOffset === 0 ? edit.insert($at.before(), another($at.parent)) : edit.split($at.pos);
};

/** A new line of code. One after an empty line at the end is a paragraph instead. */
const splitCode = (edit: Transaction, $at: ResolvedPos): Transaction => {
  const { parent, parentOffset, pos } = $at;
  if (parentOffset < parent.content.size || !parent.textContent.endsWith("\n")) return edit.insertText("\n");
  return goOn(edit.delete(pos - 1, pos), { pos, block: emptyBeside(parent) });
};

const isUnderItem = ($at: ResolvedPos): boolean => {
  const parent = parentsIn($at.doc).get(String($at.parent.attrs.id));
  return $at.doc.children.some(({ type, attrs }) => attrs.id === parent && type === listItem);
};

/** Ends a list, a list within a list, a quote or a heading. */
const leave = (edit: Transaction, $at: ResolvedPos): Transaction =>
  $at.parent.type === listItem && isUnderItem($at)
    ? edit.setNodeAttribute($at.before(), "depth", depthOf($at.parent) - 1)
    : edit.setNodeMarkup($at.before(), paragraph, placeOf($at.parent));

/** Ends a line. */
export const enter: Edit = ({ tr: edit, selection }) => {
  if (!(selection instanceof NodeSelection)) edit.deleteSelection();
  const { $from, to } = edit.selection;
  const { parent } = $from;
  if (!parent.isTextblock) return goOn(edit, { pos: to, block: emptyBeside(edit.doc.child($from.index(0))) });
  if (parent.type.spec.code === true) return splitCode(edit, $from);
  return parent.content.size === 0 && parent.type !== paragraph ? leave(edit, $from) : split(edit, $from);
};

/** Breaks a line within a block. */
export const breakLine: Edit = ({ tr, selection: { $from } }) => ($from.parent.isTextblock ? tr.insertText("\n") : tr);
