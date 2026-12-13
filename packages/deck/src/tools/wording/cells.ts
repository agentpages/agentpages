import type { DeckCells, DeckOp } from "@agentpages/protocol";
import type { TableCell } from "../../html/content.js";
import { mustBeRead } from "../guard.js";
import { refusedFor } from "../refused.js";
import { elementsIn } from "../snapshot.js";
import { type Bench, foundIn } from "../targets.js";
import { rewriteLetters } from "./edits.js";
import type { TextPlace } from "./parts.js";
import { plainText } from "./runs.js";

type Replacing = Extract<DeckOp, { op: "replace" }>;

/** Whether a target is of the cells of a table. */
export const areCells = (target: object): boolean => "row" in target || "col" in target;

/** A cell that goes into a grid, in the first place of a row that is free. */
const placed = (grid: number[][], { row, cell, spans: { colspan = 1, rowspan = 1 } }: { row: number; cell: number; spans: Pick<TableCell, "colspan" | "rowspan"> }): void => {
  const taken = grid[row] ?? [];
  const col = Math.min(...[...taken.keys(), taken.length].filter((at) => !(at in taken)));
  for (const line of grid.slice(row, row + rowspan)) {
    for (let at = col; at < col + colspan; at += 1) line[at] = cell;
  }
};

/** Which cell is at each place of a table, by its number among all. A merged one is at several. */
const gridOf = (rows: readonly (readonly TableCell[])[]): number[][] => {
  const grid: number[][] = rows.map(() => []);
  const cells = rows.flatMap((line, row) => line.map((spans) => ({ row, spans })));
  for (const [cell, one] of cells.entries()) placed(grid, { ...one, cell });
  return grid;
};

/** The cells that a target names, by their numbers among all of the table. */
export const cellsIn = ({ draft }: Bench, { element, row, col }: DeckCells): { slide: string; rows: TableCell[][]; cells: Set<number> } => {
  const { slide } = foundIn(elementsIn(draft.now), element);
  const content = draft.slide(slide).words.contents.get(element);
  if (content === undefined || !("rows" in content)) throw refusedFor("op_form", `target: ${element} is no table, and has no row or col.`);
  const grid = gridOf(content.rows);
  const lines = row === undefined ? grid : grid.slice(row - 1, row);
  const cells = new Set(lines.flatMap((line) => (col === undefined ? line : line.slice(col - 1, col))));
  if (cells.size > 0) return { slide, rows: content.rows, cells };
  throw refusedFor("cell_none", `target: ${element} has ${String(grid.length)} rows and ${String(Math.max(0, ...grid.map(({ length }) => length)))} columns, counted from 1.`);
};

/** Writes one cell anew. One that holds something takes the hash of its table, for a row may have come or gone above it. */
export const replaceCell = (bench: Bench, { target, content, ...guard }: Pick<Replacing, "content" | "ifHash" | "force"> & { target: DeckCells }): void => {
  const { slide, rows, cells } = cellsIn(bench, target);
  const [at, ...more] = cells;
  if (at === undefined || more.length > 0) throw refusedFor("op_form", "target: a replace is of one cell. Send row and col.");
  const { length } = rows.flat().slice(at, at + 1).map(({ words }) => plainText(words)).join("");
  if (length > 0) mustBeRead(bench, { named: { kind: "elements", ids: [target.element] }, guard });
  const part: TextPlace = { slide, element: target.element, at };
  rewriteLetters(bench, { part, range: { from: 0, to: length }, content });
};
