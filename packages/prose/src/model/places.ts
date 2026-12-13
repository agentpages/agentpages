import type { Attrs, Mark, Node } from "prosemirror-model";
import { type Kind, MAX_DEPTH, schema } from "./schema.js";

/** A block, the position right before it, and how many blocks come before it. */
export interface Block {
  node: Node;
  pos: number;
  index: number;
  /** The cell that a text in a table is in. */
  cell?: CellPlace;
}

/** A cell of a table: its row and column, from 0. */
interface CellPlace {
  table: Block;
  row: number;
  col: number;
}

/** The blocks in a node, when its content starts at a position. */
export const blocksIn = (parent: Node, start: number): Block[] => {
  const blocks: Block[] = [];
  parent.forEach((node, offset) => {
    blocks.push({ node, pos: start + offset, index: blocks.length });
  });
  return blocks;
};

export const blocksOf = (doc: Node): Block[] => blocksIn(doc, 0);

export const endOf = ({ node, pos }: Pick<Block, "node" | "pos">): number => pos + node.nodeSize;

export const idOf = (node: Node): string => String(node.attrs.id);

/** How deep a block is. What is left of a table is in nothing. */
export const depthOf = (node: Node): number => Number(node.attrs.depth ?? 0);

export const isKind = (node: Node, ...kinds: Kind[]): boolean => kinds.some((kind) => kind === node.attrs.kind);

export const isTable = (node: Node): boolean => node.type.name === "table";

export const isItem = (node: Node): boolean => isKind(node, "bullet", "ordered", "check", "toggle");

export const isFootnote = (node: Node): boolean => isKind(node, "footnote");

/** Whether something in a line is no word. */
export const isAtom = (node: Node): boolean => node.isInline && !node.isText;

/** The blocks from one on, while they are in. */
const runFrom = (all: readonly Block[], { from, step, isIn }: { from: number; step: 1 | -1; isIn: (one: Block) => boolean }): Block[] => {
  const run: Block[] = [];
  for (let at = from, one = all[at]; one !== undefined && isIn(one); at += step, one = all[at]) run.push(one);
  return run;
};

/** The number of each item of a numbered list, by the index of its block. A list goes on until a block that is in none of its items. */
export const numbersIn = (blocks: readonly Block[]): ReadonlyMap<number, number> => {
  const numbers = new Map<number, number>();
  const last: number[] = [];
  for (const { node, index } of blocks) {
    const depth = depthOf(node);
    const isNumbered = isKind(node, "ordered");
    last.length = Math.min(last.length, depth + Number(isNumbered));
    if (isNumbered) {
      const number = Number(node.attrs.start ?? (last[depth] ?? 0) + 1);
      last[depth] = number;
      numbers.set(index, number);
    }
  }
  return numbers;
};

/** Whether a block is an empty line. */
export const isBlank = (node: Node): boolean => isKind(node, "paragraph") && node.childCount === 0;

/** Whether the deeper blocks right after a block are in it. */
export const isHolder = (node: Node): boolean => isItem(node) || isKind(node, "quote", "footnote");

/** The blocks before the first that is not in. */
export const runOf = <T>(all: readonly T[], isIn: (one: T) => boolean): T[] => {
  const end = all.findIndex((one) => !isIn(one));
  return all.slice(0, end === -1 ? all.length : end);
};

const isDeeperThan = (block: Block) => ({ node }: Block): boolean => depthOf(node) > depthOf(block.node);

const isUnder = (heading: Block) => ({ node }: Block): boolean =>
  depthOf(node) >= depthOf(heading.node) && !isFootnote(node) && !(isKind(node, "heading") && Number(node.attrs.level) <= Number(heading.node.attrs.level));

/** A block and what it holds. */
export const wholeOf = (blocks: readonly Block[], block: Block): Block[] => [
  block,
  ...(isHolder(block.node) ? runFrom(blocks, { from: block.index + 1, step: 1, isIn: isDeeperThan(block) }) : []),
];

/** A block and what it is the head of: what an item holds, or the section of a heading. */
export const partOf = (blocks: readonly Block[], block: Block): Block[] =>
  isKind(block.node, "heading") ? [block, ...runFrom(blocks, { from: block.index + 1, step: 1, isIn: isUnder(block) })] : wholeOf(blocks, block);

/** Where the footnotes at the end of a document start. */
export const endOfText = (doc: Node): number => {
  const blocks = blocksOf(doc);
  const last = blocks.findLast(({ node }) => !isFootnote(node) && depthOf(node) === 0);
  const note = blocks.find(({ node, pos }) => isFootnote(node) && (last === undefined || pos > last.pos));
  return note?.pos ?? doc.content.size;
};

/** Some blocks with what they hold. */
export const wholes = (blocks: readonly Block[], some: readonly Block[]): Block[] => {
  const all = new Set(some.flatMap((block) => wholeOf(blocks, block)).map(({ pos }) => pos));
  return blocks.filter(({ pos }) => all.has(pos));
};

export const textblock = (attrs: Attrs, content: readonly Node[]): Node => schema.nodes.textblock.create(attrs, content);

export const lettersOf = (text: string, marks: readonly Mark[]): Node[] => (text === "" ? [] : [schema.text(text, marks)]);

export const withAttrs = (node: Node, attrs: Attrs): Node => node.type.create({ ...node.attrs, ...attrs }, node.content);

/** A depth so many deeper, but no deeper than a block can be. */
export const deeperBy = (depth: number, by: number): number => Math.min(MAX_DEPTH, depth + by);
