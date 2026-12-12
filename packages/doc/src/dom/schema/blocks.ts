import { blocksOf, depthOf, isHolder, isKind, type Kind } from "@agentpages/prose";
import type { Attrs, Node, ResolvedPos } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";

/** The attributes of a block, to pass on. */
export const attrsOf = ({ attrs }: Node): Record<string, unknown> => attrs;

export const isToggle = (block: Node): boolean => isKind(block, "toggle");

export const isFootnote = (block: Node): boolean => isKind(block, "footnote");

export const isParagraph = (block: Node): boolean => isKind(block, "paragraph");

export const isCode = (block: Node): boolean => isKind(block, "code");

/** How deep the blocks are among which a position is: those of the document, or of the cell of a table it is in. */
const flowDepth = ($pos: ResolvedPos): number =>
  Array.from({ length: $pos.depth }, (_, at) => $pos.depth - 1 - at).find((depth) => $pos.node(depth).type.name === "cell") ?? 0;

/** The block that a selection begins in, or that it selects. In a table, that is a block of a cell. */
export const selectedBlock = ({ selection: { $from } }: Pick<EditorState, "selection">): Node => {
  const depth = flowDepth($from);
  return $from.node(depth).child($from.index(depth));
};

/** The attributes of a text of some kind, its place aside. */
export const shape = (kind: Kind, attrs: Attrs = {}): Attrs => ({ kind, level: 1, checked: false, start: null, language: "", ...attrs });

/** A block and the position right before it. */
export interface Placed {
  node: Node;
  pos: number;
}

/** Makes the block at a position one of another kind. It stays the same block. */
export const reshape = (edit: Transaction, { pos, node, attrs }: Placed & { attrs: Attrs }): Transaction => edit.setNodeMarkup(pos, undefined, { ...attrsOf(node), ...attrs });

/** The blocks of a document from one to the one before another. */
export const blocksFrom = (doc: Node, [first, end]: [number, number]): Placed[] => {
  const blocks: Placed[] = [];
  doc.forEach((node, ...[pos, index]) => {
    if (index >= first && index < end) blocks.push({ node, pos });
  });
  return blocks;
};

/** The blocks a selection touches: those of one cell when it is in one, or else those of the document. */
export const selectedBlocks = ({ selection: { $from, $to } }: Pick<EditorState, "doc" | "selection">): Placed[] => {
  const inner = flowDepth($from);
  const depth = inner > 0 && flowDepth($to) === inner && $from.before(inner) === $to.before(inner) ? inner : 0;
  const blocks: Placed[] = [];
  const start = depth === 0 ? 0 : $from.start(depth);
  $from.node(depth).forEach((node, ...[offset, index]) => {
    if (index >= $from.index(depth) && index < $to.indexAfter(depth)) blocks.push({ node, pos: start + offset });
  });
  return blocks;
};

/** The block of an id. */
export const blockWith = (doc: Node, id: unknown): Placed | undefined => blocksOf(doc).find(({ node }) => attrsOf(node).id === id);

/** A block and those it holds. */
export const wholeOf = (blocks: readonly Placed[], at: number): Placed[] => {
  const [first, ...after] = blocks.slice(at);
  if (first === undefined) return [];
  const end = isHolder(first.node) ? after.findIndex(({ node }) => depthOf(node) <= depthOf(first.node)) : 0;
  return [first, ...after.slice(0, end === -1 ? after.length : end)];
};

export { blocksOf, endOf } from "@agentpages/prose";
