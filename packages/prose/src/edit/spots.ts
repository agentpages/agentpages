import type { DocSide, DocTarget } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { most } from "../model/numbers.js";
import { type Block, blocksIn, blocksOf, depthOf, endOf, endOfText, isHolder, isKind, partOf, wholeOf } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import type { LetterRange } from "./change.js";
import { fitting } from "./tables/content.js";
import { hitOf, namedIn } from "./target.js";

/** What a spot is beside or in. */
export interface SpotPlace {
  at: DocTarget;
  side: DocSide;
}

/** A block, and where in it some words are. */
export interface Anchor {
  block: Block;
  words?: LetterRange;
}

/** Where blocks go: a position between two others, and how deep. */
export interface BlockSpot {
  pos: number;
  depth: number;
  /** Whether it is in a cell of a table. */
  isInCell: boolean;
}

const isHead = (node: Node): boolean => isHolder(node) || isKind(node, "heading");

const isFirst = (side: DocSide): boolean => side === "before" || side === "start";

/** What a place is beside or in, unless it is the whole document. */
export const anchorOf = (blocks: readonly Block[], { at, side }: SpotPlace): Anchor | undefined => {
  if ("root" in at) return undefined;
  if ("find" in at) {
    const { block, from, to } = hitOf(blocks, at);
    return { block, words: { from, to } };
  }
  if (at.row !== undefined || at.col !== undefined) throw new Refused("wrong_target", { message: "Blocks cannot go into a table. Insert their words into a cell." });
  const named = namedIn(blocks, at.blocks);
  return { block: named.reduce((first, last) => (isFirst(side) ? first : last)) };
};

/** The position of letters that go in line, or undefined for what does not. */
export const lineSpot = ({ block, words }: Anchor, side: DocSide): number | undefined => {
  const isInside = block.node.isTextblock && !isHead(block.node);
  const spots: Record<DocSide, number | undefined> = {
    before: words?.from,
    after: words?.to,
    start: isInside ? block.pos + 1 : undefined,
    end: isInside ? endOf(block) - 1 : undefined,
  };
  return spots[side];
};

const ends = (some: readonly Block[]): number => most(some.map(endOf));

/** The spot beside or in a block. */
const blockSpot = (blocks: readonly Block[], { block, side }: { block: Block; side: DocSide }): Omit<BlockSpot, "isInCell"> => {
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

/** Where blocks go that are put in a place. The end of a document is before its footnotes. */
export const spotOf = (doc: Node, place: SpotPlace): BlockSpot => {
  const blocks = blocksOf(doc);
  const anchor = anchorOf(blocks, place);
  if (anchor === undefined) return { pos: isFirst(place.side) ? 0 : endOfText(doc), depth: 0, isInCell: false };
  const { block } = anchor;
  const $block = doc.resolve(block.pos);
  const siblings = block.cell === undefined ? blocks : blocksIn($block.parent, $block.start());
  return { ...blockSpot(siblings, { block, side: place.side }), isInCell: block.cell !== undefined };
};

/** What goes into a spot: in a cell of a table, only what a cell can hold. */
export const contentAt = ({ isInCell }: BlockSpot, nodes: readonly Node[]): Node[] => (isInCell ? fitting(nodes) : [...nodes]);
