import type { DocGuard, DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { isBlankCell } from "../../model/tables/grid.js";
import { textsIn } from "../../model/tables/cells.js";
import type { OpChange } from "../change.js";
import { styled } from "../format.js";
import { guardedBlocks } from "../guard.js";
import { removed } from "../remove.js";
import { replaced } from "../replace.js";
import { cellAdded, cellCleared, cellReplaced, type OneCell } from "./cell.js";
import { linesInserted, linesRemoved, linesReplaced, type Row } from "./lines.js";
import { type Cells, cellsNamed, type TableCells } from "./place.js";
import { cellsSet } from "./set.js";

const isCell = (cells: Cells): cells is OneCell => cells.cell !== undefined;

const isRow = (cells: Cells): cells is Row => cells.lines !== undefined;

/** The cells that an op may change: what is in a table is guarded by the hash of the table, and what is empty is not. */
const guarded = (doc: Node, { cells, guard }: { cells: TableCells; guard: DocGuard }): Cells => {
  const named = cellsNamed(doc, cells);
  if (!isCell(named) || !isBlankCell(named.cell.node)) guardedBlocks(doc, { ids: [cells.table], guard });
  return named;
};

type On<O extends DocOp["op"]> = { op: Extract<DocOp, { op: O }>; cells: TableCells };

const inserted = (doc: Node, { op: { side, content }, cells }: On<"insert">): OpChange => {
  const named = cellsNamed(doc, cells);
  if (isCell(named)) return cellAdded(doc, { cells: named, side, content });
  if (isRow(named)) return linesInserted(named, { side, content });
  return linesInserted({ ...named, lines: { axis: "row", at: 0, count: named.grid.rows.length } }, { side, content });
};

const replacedIn = (doc: Node, { op, cells }: On<"replace">): OpChange => {
  const named = guarded(doc, { cells, guard: op });
  if (isCell(named)) return cellReplaced(doc, { cells: named, content: op.content });
  return isRow(named) ? linesReplaced(named, op.content) : replaced(doc, { ...op, target: { blocks: [cells.table] } });
};

const removedIn = (doc: Node, { op, cells }: On<"delete">): OpChange => {
  const named = guarded(doc, { cells, guard: op });
  if (isCell(named)) return cellCleared(named);
  return isRow(named) ? linesRemoved(named) : removed(doc, { ...op, target: { blocks: [cells.table] } });
};

const setIn = (doc: Node, { op: { op: _, target: __, ...asked }, cells }: On<"set">): OpChange => cellsSet(cellsNamed(doc, cells), asked);

const formatted = (doc: Node, { op, cells }: On<"format">): OpChange => {
  const { table, slots } = cellsNamed(doc, cells);
  return styled(slots.flatMap((slot) => textsIn(table, slot)), op);
};

/** An op on cells, and the cells. */
export interface OnCells {
  op: Extract<DocOp, { op: "insert" | "replace" | "delete" | "set" | "format" }>;
  cells: TableCells;
}

/** What an op on cells does. */
export const cellsChanged = (doc: Node, { op, cells }: OnCells): OpChange => {
  switch (op.op) {
    case "insert":
      return inserted(doc, { op, cells });
    case "replace":
      return replacedIn(doc, { op, cells });
    case "delete":
      return removedIn(doc, { op, cells });
    case "set":
      return setIn(doc, { op, cells });
    case "format":
      return formatted(doc, { op, cells });
  }
};
