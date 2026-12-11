import type { DocOp, DocTarget } from "@agentpages/protocol";
import { Fragment, type Node } from "prosemirror-model";
import { most } from "../model/numbers.js";
import { type Block, blocksOf, deeperBy, depthOf, endOf, isBlank, isHolder, isKind, partOf, wholeOf, withAttrs } from "../model/places.js";
import { type OpChange, changeOf } from "./change.js";
import { blocksFrom, textNotices } from "./content.js";
import { typed } from "./letters.js";
import { hitOf, namedIn } from "./target.js";
import type { Side } from "./types.js";

type Insert = Extract<DocOp, { op: "insert" }>;

/** A block, and where in it some words are. */
interface Anchor {
  block: Block;
  words?: { from: number; to: number };
}

const isHead = (node: Node): boolean => isHolder(node) || isKind(node, "heading");

/** The position of letters that go in line, or undefined for content that does not. */
const lineSpot = ({ block, words }: Anchor, side: Side): number | undefined => {
  const isInside = block.node.isTextblock && !isHead(block.node);
  const spots: Record<Side, number | undefined> = {
    before: words?.from,
    after: words?.to,
    start: isInside ? block.pos + 1 : undefined,
    end: isInside ? endOf(block) - 1 : undefined,
  };
  return spots[side];
};

const ends = (some: readonly Block[]): number => most(some.map(endOf));

/** The position and depth of blocks beside or in a block. */
const blockSpot = (blocks: readonly Block[], { block, side }: { block: Block; side: Side }): { pos: number; depth: number } => {
  const depth = depthOf(block.node);
  const inside = depth + (isHolder(block.node) ? 1 : 0);
  const spots = {
    before: { pos: block.pos, depth },
    after: { pos: ends(wholeOf(blocks, block)), depth },
    start: { pos: isHead(block.node) ? endOf(block) : block.pos, depth: inside },
    end: { pos: ends(partOf(blocks, block)), depth: inside },
  };
  return spots[side];
};

const isFirst = (side: Side): boolean => side === "before" || side === "start";

/** At the start or the end of a document, or in the place of the empty paragraph that is all it has. */
const atRoot = (doc: Node, { side, content }: Insert): OpChange => {
  const { blocks, notices } = blocksFrom(content);
  if (doc.children.every(isBlank)) return changeOf({ from: 0, to: doc.content.size, content: Fragment.from(blocks) }, notices);
  const at = isFirst(side) ? 0 : doc.content.size;
  return changeOf({ from: at, to: at, content: Fragment.from(blocks) }, notices);
};

const anchorOf = (blocks: readonly Block[], { at, side }: { at: Exclude<DocTarget, { root: true }>; side: Side }): Anchor => {
  if ("find" in at) {
    const { block, from, to } = hitOf(blocks, at);
    return { block, words: { from, to } };
  }
  const named = namedIn(blocks, at.blocks);
  return { block: named.reduce((first, last) => (isFirst(side) ? first : last)) };
};

const besides = (doc: Node, op: Insert & { at: Exclude<DocTarget, { root: true }> }): OpChange => {
  const { at, side, content } = op;
  const blocks = blocksOf(doc);
  const anchor = anchorOf(blocks, { at, side });
  const pos = "text" in content ? lineSpot(anchor, side) : undefined;
  if (pos !== undefined && "text" in content) {
    return changeOf(typed(doc, { from: pos, to: pos, text: content.text }), isKind(anchor.block.node, "code") ? [] : textNotices(content.text));
  }
  const spot = blockSpot(blocks, { block: anchor.block, side });
  const written = blocksFrom(content);
  const nodes = written.blocks.map((node) => withAttrs(node, { depth: deeperBy(depthOf(node), spot.depth) }));
  return changeOf({ from: spot.pos, to: spot.pos, content: Fragment.from(nodes) }, written.notices);
};

/** What an insert does. */
export const inserted = (doc: Node, op: Insert): OpChange => ("root" in op.at ? atRoot(doc, op) : besides(doc, { ...op, at: op.at }));
