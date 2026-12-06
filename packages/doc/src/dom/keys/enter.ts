import type { Node, ResolvedPos } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, TextSelection, type Transaction } from "prosemirror-state";
import { nested, rowsOf } from "../../model/outline.js";
import { schema } from "../../model/schema.js";
import { depthOf, emptyBeside, placeOf } from "../blocks.js";

const { paragraph, quote, "list-item": listItem } = schema.nodes;

/** The empty block that goes before or after another one. Lists and quotes go on. */
const another = (block: Node): Node => {
  const { type, attrs } = block;
  return type === listItem || type === quote ? type.create({ ...attrs, id: "", index: "" }) : emptyBeside(block);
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
  const rows = nested(rowsOf($at.doc));
  const parent = rows[$at.index(0)]?.parent;
  return rows.some(({ id, node }) => id === parent && node.type === listItem);
};

/** Ends a list, a list within a list, a quote or a heading. */
const leave = (edit: Transaction, $at: ResolvedPos): Transaction =>
  $at.parent.type === listItem && isUnderItem($at)
    ? edit.setNodeAttribute($at.before(), "depth", depthOf($at.parent) - 1)
    : edit.setNodeMarkup($at.before(), paragraph, placeOf($at.parent));

const entered = ({ tr: edit, selection }: EditorState): Transaction => {
  if (!(selection instanceof NodeSelection)) edit.deleteSelection();
  const { $from, to } = edit.selection;
  const { parent } = $from;
  if (!parent.isTextblock) return goOn(edit, { pos: to, block: emptyBeside(edit.doc.child($from.index(0))) });
  if (parent.type.spec.code === true) return splitCode(edit, $from);
  return parent.content.size === 0 && parent.type !== paragraph ? leave(edit, $from) : split(edit, $from);
};

/** Ends a line. */
export const enter: Command = (state, dispatch) => {
  dispatch?.(entered(state).scrollIntoView());
  return true;
};

/** Breaks a line within a block. */
export const breakLine: Command = ({ tr, selection: { $from } }, dispatch) => {
  if ($from.parent.isTextblock) dispatch?.(tr.insertText("\n").scrollIntoView());
  return true;
};
