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

/** The most blocks that can stay where they are while a document becomes another. */
const keptBetween = (before: Node, after: Node): Kept[] => {
  const old = new Map(rowsOf(before).map((row) => [row.id, row]));
  const same = rowsOf(after).flatMap((now) => {
    const was = old.get(now.id);
    return was !== undefined && isKept({ was, now }) ? [{ was, now }] : [];
  });
  return inOrder(same, (one, other) => one.was.pos < other.was.pos);
};

interface Neighbours {
  last: Row | undefined;
  next: Row | undefined;
}

/** Where the blocks between two others begin and end. */
const gapBetween = ({ last, next }: Neighbours, doc: Node): [number, number] => [
  last === undefined ? 0 : last.pos + last.node.nodeSize,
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
  rowsOf(after).forEach((row, at) => {
    place(edit, { ...row, node: now.child(at) });
  });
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

/** Keeps a selection of text in the blocks it is in, when they move. */
const keepSelection = (edit: Transaction, { doc, selection }: EditorState): void => {
  if (!(selection instanceof TextSelection)) return;
  const [anchor] = positionsOf(edit.doc, spotAt(doc, selection.anchor));
  const [head] = positionsOf(edit.doc, spotAt(doc, selection.head));
  if (anchor !== undefined && head !== undefined) edit.setSelection(TextSelection.create(edit.doc, anchor, head));
};

const FROM_STORE = "agentpages-from-store";

/** Whether a transaction shows what the Store has, so that it is no edit of the person's. */
export const isFromStore = (transaction: Transaction): boolean => transaction.getMeta(FROM_STORE) === true;

/** What makes an editor show another document: no edit of the person's, and nothing they can undo. */
export const showing = (editor: EditorState, doc: Node): Transaction => {
  const edit = editor.tr.setMeta(FROM_STORE, true).setMeta("addToHistory", false);
  reshape(edit, doc);
  keepSelection(edit, editor);
  return edit.setStoredMarks(editor.storedMarks);
};
