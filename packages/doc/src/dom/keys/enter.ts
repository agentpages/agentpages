import { depthOf, isHolder, isItem } from "@agentpages/prose";
import type { Attrs, Node, ResolvedPos } from "prosemirror-model";
import { NodeSelection, TextSelection, type Transaction } from "prosemirror-state";
import { attrsOf, blocksOf, endOf, isCode, isFootnote, isParagraph, isToggle, reshape, selectedBlock, shape, wholeOf } from "../schema/blocks.js";
import { schema } from "../schema/schema.js";
import { openIn } from "../structure/toggles.js";
import type { Edit } from "./edits.js";

const { textblock } = schema.nodes;

/** What the block after or before another one is: lists and quotes go on. */
const likeness = (block: Node): Attrs => ({
  ...shape("paragraph"),
  ...(isHolder(block) ? { kind: attrsOf(block).kind } : {}),
  id: null,
  depth: depthOf(block),
});

/** Puts a block of text at a position and the cursor into it. */
const goOn = (edit: Transaction, { pos, attrs }: { pos: number; attrs: Attrs }): Transaction => {
  edit.insert(pos, textblock.create(attrs));
  return edit.setSelection(TextSelection.create(edit.doc, pos + 1));
};

/** Starts a block at the end of one. When that holds blocks, the new one is the first of them. */
const startBlock = (edit: Transaction, $at: ResolvedPos): Transaction => {
  const next = edit.doc.maybeChild($at.index(0) + 1);
  const isInside = isHolder($at.parent) && next !== null && depthOf(next) > depthOf($at.parent);
  return goOn(edit, { pos: $at.after(), attrs: isInside ? { ...likeness(next), depth: depthOf(next) } : likeness($at.parent) });
};

/** Starts a block after a toggle and what it hides. */
const startAfter = (edit: Transaction, $at: ResolvedPos): Transaction => {
  const whole = wholeOf(blocksOf(edit.doc), $at.index(0));
  return goOn(edit, { pos: Math.max(...whole.map(endOf)), attrs: likeness($at.parent) });
};

/** Starts a block at the end of a toggle: in it, unless it is closed over what it has. */
const startInToggle = (edit: Transaction, { $at, isOpen }: { $at: ResolvedPos; isOpen: boolean }): Transaction => {
  const isEmpty = wholeOf(blocksOf(edit.doc), $at.index(0)).length === 1;
  if (isEmpty) return goOn(edit, { pos: $at.after(), attrs: { ...shape("paragraph"), id: null, depth: depthOf($at.parent) + 1 } });
  return isOpen ? startBlock(edit, $at) : startAfter(edit, $at);
};

const split = (edit: Transaction, $at: ResolvedPos): Transaction => {
  const { parent, parentOffset, pos } = $at;
  if (parentOffset === parent.content.size) return startBlock(edit, $at);
  if (parentOffset === 0) return edit.insert($at.before(), textblock.create(likeness(parent)));
  return edit.split(pos, 1, [{ type: textblock, attrs: { ...parent.attrs, id: null, checked: false, start: null } }]);
};

/** A new line of code. One after an empty line at the end is a paragraph instead. */
const splitCode = (edit: Transaction, $at: ResolvedPos): Transaction => {
  const { parent, parentOffset, pos } = $at;
  if (parentOffset < parent.content.size || !parent.textContent.endsWith("\n")) return edit.insertText("\n");
  return goOn(edit.delete(pos - 1, pos), { pos, attrs: likeness(parent) });
};

/** Ends a list, a list within a list, a quote or a heading. */
const leave = (edit: Transaction, $at: ResolvedPos): Transaction => {
  const { parent } = $at;
  const isWithin = depthOf(parent) > 0 && (isItem(parent) || isParagraph(parent));
  return reshape(edit, { pos: $at.before(), node: parent, attrs: isWithin ? { depth: depthOf(parent) - 1 } : shape("paragraph") });
};

const isLeaving = (block: Node): boolean => block.content.size === 0 && (!isParagraph(block) || depthOf(block) > 0);

/** Ends a line. */
export const enter: Edit = (state) => {
  const { tr: edit, selection } = state;
  if (!(selection instanceof NodeSelection)) edit.deleteSelection();
  const { $from, to } = edit.selection;
  const { parent } = $from;
  if (!parent.isTextblock) return goOn(edit, { pos: to, attrs: likeness(selectedBlock(edit)) });
  if (isCode(parent)) return splitCode(edit, $from);
  if (isFootnote(parent)) return edit.insertText("\n");
  if (isLeaving(parent)) return leave(edit, $from);
  const isToggleEnd = isToggle(parent) && $from.parentOffset === parent.content.size;
  return isToggleEnd ? startInToggle(edit, { $at: $from, isOpen: openIn(state).has(attrsOf(parent).id) }) : split(edit, $from);
};

/** Breaks a line within a block. */
export const breakLine: Edit = ({ tr, selection: { $from } }) => ($from.parent.isTextblock ? tr.insertText("\n") : tr);
