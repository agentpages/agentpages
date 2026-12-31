import type { TableCell } from "../../html/content.js";

/** Rows go down a table, and columns across it. */
export type TableAxis = "row" | "col";

interface Spans {
  colspan?: number;
  rowspan?: number;
}

/** A cell, with the first row and column it is in, and how many it takes. */
export interface GridCell {
  cell: TableCell;
  /** Its number among all cells of the table, unless it is new. */
  was?: number;
  row: number;
  col: number;
  rowspan: number;
  colspan: number;
}

/** Some rows or columns that follow each other. */
export interface TableLines {
  axis: TableAxis;
  from: number;
  count: number;
}

const SPANS = { row: "rowspan", col: "colspan" } as const;

const BLANK: TableCell = { header: false, classes: [], style: {}, words: [] };

/** A cell that goes into a grid, in the first place of a row that is free. */
const placed = (grid: number[][], { row, cell, spans: { colspan = 1, rowspan = 1 } }: { row: number; cell: number; spans: Spans }): void => {
  const taken = grid[row] ?? [];
  const col = Math.min(...[...taken.keys(), taken.length].filter((at) => !(at in taken)));
  for (const line of grid.slice(row, row + rowspan)) {
    for (let at = col; at < col + colspan; at += 1) line[at] = cell;
  }
};

/** Which cell is at each place of a table, by its number among all. A merged one is at several. */
export const gridOf = (rows: readonly (readonly Spans[])[]): number[][] => {
  const grid: number[][] = rows.map(() => []);
  const cells = rows.flatMap((line, row) => line.map((spans) => ({ row, spans })));
  for (const [cell, one] of cells.entries()) placed(grid, { ...one, cell });
  return grid;
};

export const widthOf = (grid: readonly (readonly number[])[]): number => Math.max(0, ...grid.map(({ length }) => length));

/** The cells of a table by their places. Where a row is shorter than others, it has blank ones. */
export const slotsOf = (rows: readonly (readonly TableCell[])[]): GridCell[] => {
  const grid = gridOf(rows);
  const [cells, seen, width] = [rows.flat(), new Set<number>(), widthOf(grid)];
  const slotAt = ({ line, row, col }: { line: readonly number[]; row: number; col: number }): GridCell[] => {
    const was = line[col];
    if (was === undefined) return [{ cell: BLANK, row, col, rowspan: 1, colspan: 1 }];
    if (seen.has(was)) return [];
    seen.add(was);
    return cells.slice(was, was + 1).map((cell) => ({ cell, was, row, col, rowspan: Math.min(cell.rowspan ?? 1, grid.length - row), colspan: cell.colspan ?? 1 }));
  };
  return grid.flatMap((line, row) => Array.from({ length: width }, (_place, col) => slotAt({ line, row, col })).flat());
};

/** The cells that begin in each row, from the left. */
export const rowsOf = (slots: readonly GridCell[], count: number): GridCell[][] => Array.from({ length: count }, (_, row) => slots.filter((slot) => slot.row === row).toSorted((one, other) => one.col - other.col));

/** A cell with the spans of its place. */
export const cellOf = ({ cell: { colspan: _col, rowspan: _row, ...cell }, colspan, rowspan }: GridCell): TableCell => ({ ...cell, ...(colspan > 1 && { colspan }), ...(rowspan > 1 && { rowspan }) });

/** Makes room for rows or columns. A cell that is on both sides of them gets wider. */
export const opened = (slots: readonly GridCell[], { axis, from, count }: TableLines): GridCell[] =>
  slots.map((slot) => {
    const span = SPANS[axis];
    if (slot[axis] >= from) return { ...slot, [axis]: slot[axis] + count };
    return slot[axis] + slot[span] > from ? { ...slot, [span]: slot[span] + count } : slot;
  });

/** Takes one row or column out. A cell that is in others too gets narrower. */
export const without = (slots: readonly GridCell[], { axis, from }: Omit<TableLines, "count">): GridCell[] =>
  slots.flatMap((slot) => {
    const span = SPANS[axis];
    if (slot[axis] > from) return [{ ...slot, [axis]: slot[axis] - 1 }];
    if (slot[axis] + slot[span] <= from) return [slot];
    return [{ ...slot, [span]: slot[span] - 1 }].filter((one) => one[span] > 0);
  });
