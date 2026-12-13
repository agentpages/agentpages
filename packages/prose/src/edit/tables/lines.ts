import type { DocContent, DocSide } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { most } from "../../model/numbers.js";
import { idOf } from "../../model/places.js";
import { Refused } from "../../model/refusal.js";
import { covers, type Slot } from "../../model/tables/grid.js";
import { type Lines, withLines, withoutLines } from "../../model/tables/shape.js";
import type { OpChange } from "../change.js";
import { type CellRows, retexted, rowsFrom } from "./content.js";
import { type Cells, shapeOf, tableChange } from "./place.js";

export type Row = Cells & { lines: Lines };

/** The rows or columns to insert, and what is in them. */
interface Insertion {
  lines: Lines;
  rows: CellRows;
}

const longest = (rows: CellRows): number => most([0, ...rows.map((row) => row.length)]);

const insertionOf = ({ grid, lines: { axis, at } }: Row, rows: CellRows): Insertion => {
  const size = { row: rows.length, col: longest(rows) };
  const room = axis === "row" ? size.col <= grid.width : size.row <= grid.rows.length;
  if (!room) throw new Refused("wrong_target", { message: `That is ${String(size.row)} by ${String(size.col)} cells, and the table has ${shapeOf(grid)}. A row of it is a line, and a column a line for each row.` });
  return { lines: { axis, at, count: Math.max(1, size[axis]) }, rows };
};

/** What is written in a cell of new rows or columns. */
const cellFor = ({ lines: { axis, at }, rows }: Insertion, { row, col }: Slot): Node | undefined =>
  axis === "row" ? rows[row - at]?.[col] : rows[row]?.[col - at];

const written = (slot: Slot, cell: Node | undefined): Slot => (cell === undefined || slot.at !== undefined ? slot : { ...slot, node: retexted(slot.node, cell.children) });

/** Puts rows or columns before or after one. */
export const linesInserted = ({ lines, ...cells }: Row, { side, content }: { side: DocSide; content: DocContent }): OpChange => {
  const at = side === "before" || side === "start" ? lines.at : lines.at + lines.count;
  const insertion = insertionOf({ ...cells, lines: { ...lines, at } }, rowsFrom(content));
  const grid = withLines(cells.grid, insertion.lines);
  return tableChange(cells, { grid: { ...grid, slots: grid.slots.map((slot) => written(slot, cellFor(insertion, slot))) } });
};

export const linesRemoved = ({ grid, lines, table }: Row): OpChange => tableChange({ table }, { grid: withoutLines(grid, lines) });

/** Writes the cells of a row or a column anew. */
export const linesReplaced = ({ grid, lines, slots, table }: Row, content: DocContent): OpChange => {
  const { rows } = insertionOf({ grid, lines, slots, table }, rowsFrom(content));
  const cellOf = (slot: Slot): Node | undefined => cellFor({ lines, rows }, slot);
  const count = lines.axis === "row" ? rows.length : longest(rows);
  if (count !== 1) throw new Refused("wrong_target", { message: `Write one ${lines.axis} in place of one. Table ${idOf(table.node)} has ${shapeOf(grid)}.` });
  const isIn = ({ row, col }: Slot): boolean => slots.some((slot) => covers(slot, { row, col }));
  const now = grid.slots.map((slot) => (isIn(slot) ? { ...slot, node: retexted(slot.node, cellOf(slot)?.children ?? []) } : slot));
  return tableChange({ table }, { grid: { ...grid, slots: now } });
};

