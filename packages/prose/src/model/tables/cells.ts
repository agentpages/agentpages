import { type Block, blocksIn, isTable } from "../places.js";
import { gridOf, type Slot } from "./grid.js";

/** The texts of a cell. */
export const textsIn = (table: Block, { node, row, col, at = 0 }: Slot): Block[] =>
  blocksIn(node, table.pos + at + 2).map((block) => ({ ...block, cell: { table, row, col } }));

/** Blocks, with the texts of a table in place of it. */
export const textsAmong = (blocks: readonly Block[]): Block[] =>
  blocks.flatMap((block) => (isTable(block.node) ? gridOf(block.node).slots.flatMap((slot) => textsIn(block, slot)) : [block]));

/** The blocks that some texts are in or are, each once. */
export const outermost = (blocks: readonly Block[]): Block[] => {
  const all = new Map(blocks.map((block) => block.cell?.table ?? block).map((block) => [block.pos, block]));
  return [...all.values()];
};
