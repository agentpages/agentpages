import type { DeckCells, DeckInserted, DeckSide } from "@agentpages/protocol";
import type { TableCell } from "../../html/content.js";
import { refusedFor } from "../refused.js";
import type { Bench } from "../targets.js";
import { cellsIn, type CellGuard, lineNow, mustBeReadIn, replaceCell, type HeldTable, tableIn } from "./cells.js";
import { type TableAxis, cellOf, gridOf, type TableLines, opened, rowsOf, type GridCell, slotsOf, widthOf, without } from "./grid.js";
import { areRows, readRows } from "./reading.js";
import { rewriteWords } from "./written.js";

/** Writes a table with other cells, and notes where those that stay are now. */
const keep = ({ draft }: Bench, { slide, element, rows }: Pick<HeldTable, "slide" | "element"> & { rows: GridCell[][] }): void => {
  const { words } = draft.slide(slide);
  draft.trail.cells({ slide, element }, new Map(rows.flat().flatMap(({ was }, at): [number, number][] => (was === undefined ? [] : [[was, at]]))));
  rewriteWords(draft, { slide, element, held: { ...words, contents: new Map([...words.contents, [element, { rows: rows.map((cells) => cells.map(cellOf)) }]]) } });
};

/** Puts new cells in the room that was made for them: as rows, or in each row between its cells. */
const joined = (rows: readonly GridCell[][], { sent, lines: { axis, from } }: { sent: GridCell[][]; lines: TableLines }): GridCell[][] => {
  if (axis === "row") return rows.toSpliced(from, sent.length, ...sent);
  return rows.map((cells, row) => [...cells.filter(({ col }) => col < from), ...(sent[row] ?? []), ...cells.filter(({ col }) => col >= from)]);
};

const newSlots = (rows: readonly TableCell[][]): GridCell[][] => rows.map((cells) => cells.map((cell) => ({ cell, row: 0, col: 0, rowspan: cell.rowspan ?? 1, colspan: cell.colspan ?? 1 })));

const sizeText = ({ row, col }: HeldTable["size"]): string => `${String(row)} rows and ${String(col)} columns`;

const FORM = { row: "Send a <tr> for each new row, with a cell for every column", col: "Send a <tr> for every row, also the first, with only its new cells" } as const;

/** Puts rows or columns at a place, which is how many there are before them. */
const insertAt = (bench: Bench, { table, axis, from, html }: { table: HeldTable; axis: TableAxis; from: number; html: string }): void => {
  const sent = readRows(bench.draft, { ...table, sent: html });
  const count = axis === "row" ? sent.length : widthOf(gridOf(sent));
  const size = { ...table.size, [axis]: table.size[axis] + count };
  const lines = { axis, from, count };
  const rows = joined(rowsOf(opened(slotsOf(table.rows), lines), size.row), { sent: newSlots(sent), lines });
  const isWhole = (axis === "row" || sent.length === size.row) && gridOf(rows).every((line) => Object.keys(line).length === size.col);
  if (!isWhole) throw refusedFor("op_form", `content.html: these cells do not fit ${table.element}, which has ${sizeText(table.size)} at this op. ${FORM[axis]}, or <td></td> where one is empty.`);
  bench.draft.trail.lines({ element: table.element, axis }, { from, gone: 0, come: count });
  keep(bench, { ...table, rows });
};

const rowsIn = (content: DeckInserted): string => {
  if ("html" in content && areRows(content.html)) return content.html;
  throw refusedFor("op_form", `content: rows and columns are sent as html of <tr>. ${FORM.row}. Beside a column: ${FORM.col}.`);
};

/** Inserts rows or columns before or after one. */
export const insertLines = (bench: Bench, { at, side, content }: { at: DeckCells; side: DeckSide; content: DeckInserted }): void => {
  const table = tableIn(bench, at);
  if (at.row !== undefined && at.col !== undefined) throw refusedFor("op_form", "at: this is one cell. Send row or col alone to insert beside it, or replace the cell.");
  if (side !== "before" && side !== "after") throw refusedFor("op_form", `side is "${side}", and a row or a column takes "before" or "after".`);
  const [axis, line]: [TableAxis, number] = at.row === undefined ? ["col", Number(at.col)] : ["row", at.row];
  const from = bench.draft.trail.gap({ element: table.element, axis }, side === "before" ? line - 1 : line);
  insertAt(bench, { table, axis, from, html: rowsIn(content) });
};

/** Inserts rows over or under all that a table has. */
export const insertRows = (bench: Bench, { table, side, content }: { table: HeldTable; side: DeckSide; content: DeckInserted }): void => {
  insertAt(bench, { table, axis: "row", from: side === "start" ? 0 : table.size.row, html: rowsIn(content) });
};

/** Removes a row or a column, or the words of a cell. */
export const removeLines = (bench: Bench, { target, ...guard }: CellGuard & { target: DeckCells }): void => {
  const { element, row, col } = target;
  if (row !== undefined && col !== undefined) {
    replaceCell(bench, { target, ...guard });
    return;
  }
  const table = cellsIn(bench, target);
  const axis = row === undefined ? "col" : "row";
  const from = lineNow(bench, { element, axis, line: Number(target[axis]) });
  if (table.size[axis] === 1) throw refusedFor("op_form", `target: this is the only ${axis} of ${element}. Delete the element with target { "element": "${element}" } and its ifHash.`);
  mustBeReadIn(bench, { table, guard });
  bench.draft.trail.lines({ element, axis }, { from, gone: 1, come: 0 });
  keep(bench, { ...table, rows: rowsOf(without(slotsOf(table.rows), { axis, from }), table.size.row - (axis === "row" ? 1 : 0)) });
};
