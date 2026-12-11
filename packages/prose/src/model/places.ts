import type { Attrs, Mark, Node } from "prosemirror-model";
import { ATOMS, CHIPS, type Kind, schema } from "./schema.js";

/** A block, and the position right before it. */
export interface Block {
  node: Node;
  pos: number;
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
    blocks.push({ node, pos: start + offset });
  });
  return blocks;
};

export const blocksOf = (doc: Node): Block[] => blocksIn(doc, 0);

export const endOf = ({ node, pos }: Block): number => pos + node.nodeSize;

export const idOf = (node: Node): string => String(node.attrs.id);

export const depthOf = (node: Node): number => Number(node.attrs.depth);

export const isKind = (node: Node, ...kinds: Kind[]): boolean => kinds.some((kind) => kind === node.attrs.kind);

export const isTable = (node: Node): boolean => node.type === schema.nodes.table;

export const isItem = (node: Node): boolean => isKind(node, "bullet", "ordered", "check", "toggle");

export const isFootnote = (node: Node): boolean => isKind(node, "footnote");

/** The number of an item of a numbered list. */
export const numberOf = (blocks: readonly Block[], { node, pos }: Block): number => {
  const before = blocks.filter((other) => other.pos <= pos).toReversed();
  const around = runOf(before, (other) => depthOf(other.node) >= depthOf(node)).filter((other) => depthOf(other.node) === depthOf(node));
  const list = runOf(around, (other) => isKind(other.node, "ordered"));
  const first = list.findIndex((other) => other.node.attrs.start !== null);
  return first === -1 ? list.length : Number(list[first]?.node.attrs.start) + first;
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
export const wholeOf = (blocks: readonly Block[], block: Block): Block[] => {
  const after = blocks.filter(({ pos }) => pos > block.pos);
  return [block, ...(isHolder(block.node) ? runOf(after, isDeeperThan(block)) : [])];
};

/** A block and what it is the head of: what an item holds, or the section of a heading. */
export const partOf = (blocks: readonly Block[], block: Block): Block[] => {
  const after = blocks.filter(({ pos }) => pos > block.pos);
  return isKind(block.node, "heading") ? [block, ...runOf(after, isUnder(block))] : wholeOf(blocks, block);
};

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

/** Whether a mark makes its letter an atom. */
export const isAtomMark = ({ type }: Mark): boolean => ATOMS.some((name) => name === type.name);

/** The mark of an atom that a letter is, if it is one. */
export const atomOf = ({ marks }: Pick<Node, "marks">): Mark | undefined => marks.find(isAtomMark);

/** Marks without those of atoms, which belong to one letter only. */
export const withoutAtoms = (marks: readonly Mark[]): Mark[] => marks.filter((mark) => !isAtomMark(mark));

export const lettersOf = (text: string, marks: readonly Mark[]): Node[] => (text === "" ? [] : [schema.text(text, marks)]);

export const withAttrs = (node: Node, attrs: Attrs): Node => node.type.create({ ...node.attrs, ...attrs }, node.content);

/** A chip in a document: the letter at `from`, its mark, and every mark of its letter. */
export interface Chip {
  mark: Mark;
  marks: readonly Mark[];
  from: number;
}

/** Every chip of a document, a letter each. */
export const chipsIn = (doc: Node): Chip[] => {
  const all: Chip[] = [];
  doc.descendants((node, from) => {
    const mark = node.marks.find(({ type }) => CHIPS.some((name) => name === type.name));
    if (mark !== undefined) all.push(...Array.from(node.textContent, (_, at) => ({ mark, marks: node.marks, from: from + at })));
  });
  return all;
};
