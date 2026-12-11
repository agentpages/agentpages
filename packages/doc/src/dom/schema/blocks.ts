import type { Kind } from "@agentpages/prose";
import type { Attrs, Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";

/** The attributes of a block, to pass on. */
export const attrsOf = ({ attrs }: Node): Record<string, unknown> => attrs;

export const depthOf = ({ attrs }: Node): number => Number(attrs.depth);

export const isKind = ({ attrs }: Node, ...kinds: Kind[]): boolean => kinds.some((kind) => kind === attrs.kind);

export const isItem = (block: Node): boolean => isKind(block, "bullet", "ordered", "check");

export const isParagraph = (block: Node): boolean => isKind(block, "paragraph");

export const isCode = (block: Node): boolean => isKind(block, "code");

/** Whether the deeper blocks right after a block are in it. */
export const isHolder = (block: Node): boolean => isItem(block) || isKind(block, "quote");

/** The block that a selection begins in, or that it selects. */
export const selectedBlock = ({ doc, selection }: Pick<EditorState, "doc" | "selection">): Node => doc.child(Math.min(selection.$from.index(0), doc.childCount - 1));

/** The attributes of a text of some kind, its place aside. */
export const shape = (kind: Kind, attrs: Attrs = {}): Attrs => ({ kind, level: 1, checked: false, start: null, language: "", ...attrs });

/** Makes the block at a position one of another kind. It stays the same block. */
export const reshape = (edit: Transaction, { pos, attrs }: { pos: number; attrs: Attrs }): Transaction =>
  edit.setNodeMarkup(pos, undefined, { ...edit.doc.nodeAt(pos)?.attrs, ...attrs });

/** A block and the position right before it. */
export interface Placed {
  node: Node;
  pos: number;
}

/** The blocks a selection touches. */
export const selectedBlocks = ({ doc, selection: { $from, $to } }: Pick<EditorState, "doc" | "selection">): Placed[] => {
  const blocks: Placed[] = [];
  doc.forEach((node, ...[pos, index]) => {
    if (index >= $from.index(0) && index < $to.indexAfter(0)) blocks.push({ node, pos });
  });
  return blocks;
};
