import { closeHistory } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import { type EditorState, TextSelection, type Transaction } from "prosemirror-state";
import { ReplaceStep, type Transform } from "prosemirror-transform";
import { inOrder } from "../model/order.js";
import { type Row, rowsOf } from "../model/outline.js";
import { place } from "../model/settle.js";

/** A block that is the same before and after, but for its place. */
interface Kept {
  was: Row;
  now: Row;
}

const isKept = ({ was: { node }, now }: Kept): boolean =>
  node.type.create({ ...node.attrs, depth: now.depth, index: now.index }, node.content).eq(now.node);

const endOf = ({ pos, node }: Row): number => pos + node.nodeSize;

/** The most blocks that can stay where they are while a document becomes another. */
const keptBetween = (before: Node, after: Node): Kept[] => {
  const old = new Map(rowsOf(before).map((row) => [row.id, row]));
  const same = rowsOf(after).flatMap((now) => {
    const was = old.get(now.id);
    return was !== undefined && isKept({ was, now }) ? [{ was, now }] : [];
  });
  return inOrder(same, (one, other) => endOf(one.was) <= other.was.pos);
};

/** The ids of the blocks that are made anew when a document becomes another. */
export const madeAnew = (before: Node, after: Node): string[] => {
  const kept = new Set(keptBetween(before, after).map(({ now }) => now.id));
  return rowsOf(after).map(({ id }) => id).filter((id) => !kept.has(id));
};

interface Neighbours {
  last: Row | undefined;
  next: Row | undefined;
}

/** Where the blocks between two others begin and end. */
const gapBetween = ({ last, next }: Neighbours, doc: Node): [number, number] => [
  last === undefined ? 0 : endOf(last),
  next === undefined ? doc.content.size : next.pos,
];

/** Makes the document of an edit into another one. The blocks they have in common stay, and those that move are made anew. */
export const reshape = (edit: Transform, after: Node): void => {
  const before = edit.doc;
  const kept = keptBetween(before, after);
  for (let at = kept.length; at >= 0; at -= 1) {
    const was = gapBetween({ last: kept[at - 1]?.was, next: kept[at]?.was }, before);
    const now = gapBetween({ last: kept[at - 1]?.now, next: kept[at]?.now }, after);
    const step = new ReplaceStep(...was, after.slice(...now));
    if (step.to > step.from || step.slice.size > 0) edit.step(step);
  }
  const now = edit.doc;
  place(edit, rowsOf(after).map((row, at) => Object.assign(row, { node: now.child(at) })));
};

/** A place in the text of a block, whatever is before the block. */
interface Spot {
  id: unknown;
  offset: number;
}

const spotAt = (doc: Node, pos: number): Spot => {
  const resolved = doc.resolve(pos);
  return { id: resolved.node(1).attrs.id, offset: resolved.parentOffset };
};

const positionsOf = (doc: Node, { id, offset }: Spot): number[] =>
  rowsOf(doc)
    .filter((row) => row.id === id && row.node.isTextblock)
    .map(({ pos, node }) => pos + 1 + Math.min(offset, node.content.size));

/** The id of the block the cursor is in. Undefined when it is in no text. */
export const cursorBlock = ({ doc, selection }: EditorState): unknown =>
  selection instanceof TextSelection ? spotAt(doc, selection.head).id : undefined;

/** Keeps a selection of text in the blocks it is in, when they move. When one goes, the end that is left is the cursor. */
const keepSelection = (edit: Transaction, { doc, selection }: EditorState): void => {
  if (!(selection instanceof TextSelection)) return;
  const [anchor, head] = [selection.anchor, selection.head].flatMap((pos) => positionsOf(edit.doc, spotAt(doc, pos)));
  if (anchor !== undefined) edit.setSelection(TextSelection.create(edit.doc, anchor, head));
};

/** What makes an editor show another document: no edit of the person's, and nothing they can undo. */
export const showing = (editor: EditorState, doc: Node): Transaction => {
  const edit = closeHistory(editor.tr).setMeta("addToHistory", false);
  reshape(edit, doc);
  keepSelection(edit, editor);
  return edit.setStoredMarks(editor.storedMarks);
};
