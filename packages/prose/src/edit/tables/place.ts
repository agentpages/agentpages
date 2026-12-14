import type { DocGuard, DocTarget } from "@agentpages/protocol";
import { Fragment, type Node } from "prosemirror-model";
import { blockNamed } from "../../read/named.js";
import { type Block, blocksOf, endOf, idOf, isTable } from "../../model/places.js";
import { Refused } from "../../model/refusal.js";
import { type GridArea, type Lines, slotsIn } from "../../model/tables/shape.js";
import { type Grid, gridOf, isBlankCell, MOST_CELLS, type GridSlot, tableOf } from "../../model/tables/grid.js";
import { changeOf, type OpChange } from "../change.js";
import { guardedBlocks } from "../guard.js";
import { between, withAttrsSet } from "./between.js";

/** A table, and a row, a column or a cell of it, from 1. */
export interface TableCells {
  table: string;
  row?: number | undefined;
  col?: number | undefined;
}

/** Some cells of a table. */
export interface Cells {
  table: Block;
  grid: Grid;
  /** Those that are named, and every one that a merged cell brings along. */
  slots: readonly GridSlot[];
  /** The row or the column they are, if they are one. */
  lines?: Lines;
  /** The cell, if it is one. */
  cell?: GridSlot;
}

export type OneCell = Cells & { cell: GridSlot };

export type Row = Cells & { lines: Lines };

export const shapeOf = ({ rows, width }: Grid): string => `${String(rows.length)} rows and ${String(width)} columns`;

const tableNamed = (doc: Node, id: string): Block => {
  const block = blockNamed(blocksOf(doc), id);
  if (!isTable(block.node)) throw new Refused("wrong_target", { message: `Block ${idOf(block.node)} is not a table. \`row\` and \`col\` are of one: send its id, or leave them out.` });
  return block;
};

const areaNamed = ({ rows, width }: Grid, { row, col }: TableCells): GridArea => ({
  row: (row ?? 1) - 1,
  rowspan: row === undefined ? rows.length : 1,
  col: (col ?? 1) - 1,
  colspan: col === undefined ? width : 1,
});

const checked = ({ grid, table }: Pick<Cells, "grid" | "table">, { row = 1, col = 1 }: TableCells): void => {
  const isThere = row >= 1 && row <= grid.rows.length && col >= 1 && col <= grid.width;
  if (!isThere) throw new Refused("cell_none", { message: `Table ${idOf(table.node)} has ${shapeOf(grid)}, counted from 1. There is no row ${String(row)} column ${String(col)}.` });
};

/** A single cell, or a row or a column of a table. */
const partNamed = (doc: Node, target: TableCells): OneCell | Row => {
  const table = tableNamed(doc, target.table);
  const grid = gridOf(table.node);
  checked({ grid, table }, target);
  const { row, col } = target;
  const area = areaNamed(grid, target);
  const slots = slotsIn(grid, area);
  const [cell] = slots;
  if (row !== undefined && col !== undefined && cell !== undefined) return { table, grid, slots, cell };
  const lines: Lines = row === undefined ? { axis: "col", at: area.col, count: 1 } : { axis: "row", at: area.row, count: 1 };
  return { table, grid, slots, lines };
};

/** The cells that a target names. */
export const cellsNamed = (doc: Node, target: TableCells): Cells => {
  if (target.row !== undefined || target.col !== undefined) return partNamed(doc, target);
  const table = tableNamed(doc, target.table);
  const grid = gridOf(table.node);
  return { table, grid, slots: grid.slots };
};

/** The table that a target is, and nothing else. */
export const wholeTable = (doc: Node, target: DocTarget): TableCells | undefined => {
  if (!("blocks" in target)) return undefined;
  const [id, ...more] = target.blocks;
  if (id === undefined || more.length > 0) return undefined;
  const { node } = blockNamed(blocksOf(doc), id);
  return isTable(node) ? { table: idOf(node) } : undefined;
};

/** Makes a table what a grid says, or nothing when there are no cells left. */
export const tableChange = ({ table }: Pick<Cells, "table">, { grid, attrs = {} }: { grid: Grid; attrs?: Record<string, unknown> }): OpChange => {
  if (grid.rows.length === 0 || grid.width === 0) return changeOf({ from: table.pos, to: endOf(table), content: Fragment.empty }, []);
  if (grid.rows.length * grid.width > MOST_CELLS) throw new Refused("wrong_target", { message: `A table has at most ${String(MOST_CELLS)} cells.` });
  const laid = tableOf(table.node, grid);
  const now = laid.type.create({ ...laid.attrs, ...attrs }, laid.content);
  const difference = between({ was: table, now });
  return {
    reach: difference.splices.filter(({ from, to }) => from < to),
    splices: difference.splices,
    notices: [],
    restyle: (edit) => {
      withAttrsSet(edit, difference.attrs);
    },
  };
};

/** Cells that are one. */
export const isCell = (cells: Cells): cells is OneCell => cells.cell !== undefined;

/** The cells that an op may change: what is in a table is guarded by the hash of the table, and what is empty is not. */
export const guarded = (doc: Node, { cells, guard }: { cells: TableCells; guard: DocGuard }): OneCell | Row => {
  const named = partNamed(doc, cells);
  if (!isCell(named) || !isBlankCell(named.cell.node)) guardedBlocks(doc, { ids: [cells.table], guard });
  return named;
};
