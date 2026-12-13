import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { OpChange } from "../change.js";
import { cellAdded, cellCleared, cellReplaced } from "./cell.js";
import { linesInserted, linesRemoved, linesReplaced } from "./lines.js";
import { type Cells, cellsNamed, guarded, isCell, type Row, type TableCells } from "./place.js";
import { cellsFormatted, cellsSet } from "./set.js";

const isRow = (cells: Cells): cells is Row => cells.lines !== undefined;

type On<O extends DocOp["op"]> = { op: Extract<DocOp, { op: O }>; cells: TableCells };

const inserted = (doc: Node, { op: { side, content }, cells }: On<"insert">): OpChange => {
  const named = cellsNamed(doc, cells);
  if (isCell(named)) return cellAdded(doc, { cells: named, side, content });
  if (isRow(named)) return linesInserted(named, { side, content });
  return linesInserted({ ...named, lines: { axis: "row", at: 0, count: named.grid.rows.length } }, { side, content });
};

const replacedIn = (doc: Node, { op, cells }: On<"replace">): OpChange => {
  const named = guarded(doc, { cells, guard: op });
  return isCell(named) ? cellReplaced(doc, { cells: named, content: op.content }) : linesReplaced(named, op.content);
};

const removedIn = (doc: Node, { op, cells }: On<"delete">): OpChange => {
  const named = guarded(doc, { cells, guard: op });
  return isCell(named) ? cellCleared(named) : linesRemoved(named);
};

const setIn = (doc: Node, { op, cells }: On<"set">): OpChange => cellsSet(cellsNamed(doc, cells), op);

const formattedIn = (doc: Node, { op, cells }: On<"format">): OpChange => cellsFormatted(cellsNamed(doc, cells), op);

/** An op on cells, and the cells. */
export interface OnCells {
  op: Extract<DocOp, { op: "insert" | "replace" | "delete" | "set" | "format" }>;
  cells: TableCells;
}

/** What an op on cells does. */
export const cellsChanged = (doc: Node, { op, cells }: OnCells): OpChange => {
  if (op.op === "insert") return inserted(doc, { op, cells });
  if (op.op === "replace") return replacedIn(doc, { op, cells });
  if (op.op === "delete") return removedIn(doc, { op, cells });
  return op.op === "set" ? setIn(doc, { op, cells }) : formattedIn(doc, { op, cells });
};
