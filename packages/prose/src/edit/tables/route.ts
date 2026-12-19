import type { DocOp, DocTarget } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { blocksOf } from "../../model/places.js";
import { Refused } from "../../model/refusal.js";
import type { OpChange } from "../change.js";
import type { PlainOp } from "../plain.js";
import { hitOf } from "../target.js";
import { formattedIn, inserted, removedIn, replacedIn, setInCells } from "./ops.js";
import { type TableCells, wholeTable } from "./place.js";

const CELL_ATTRS = ["align", "color", "header", "width", "colspan", "rowspan"];

/** The cell that quoted words are in, when an op sets what the cell is. */
const cellQuoted = (doc: Node, op: Extract<DocOp, { op: "set" }>): TableCells | undefined => {
  if (!("find" in op.target) || !CELL_ATTRS.some((name) => Object.hasOwn(op, name))) return undefined;
  const { cell } = hitOf(blocksOf(doc), op.target).block;
  return cell === undefined ? undefined : { table: String(cell.table.node.attrs.id), row: cell.row + 1, col: cell.col + 1 };
};

/** The cells a target names. */
const namedCells = (target: DocTarget): TableCells | undefined => {
  if (!("blocks" in target) || (target.row === undefined && target.col === undefined)) return undefined;
  const [table, ...more] = target.blocks;
  if (table === undefined || more.length > 0) throw new Refused("wrong_target", { message: "`row` and `col` are of one table. Send its id alone in `blocks`." });
  return { table, row: target.row, col: target.col };
};

const insertedIn = (doc: Node, op: Extract<DocOp, { op: "insert" }>): TableCells | undefined =>
  namedCells(op.at) ?? (op.side === "start" || op.side === "end" ? wholeTable(doc, op.at) : undefined);

const setIn = (doc: Node, op: Extract<DocOp, { op: "set" }>): TableCells | undefined =>
  namedCells(op.target) ?? cellQuoted(doc, op) ?? wholeTable(doc, op.target);

const withCells = (cells: TableCells | undefined, run: (cells: TableCells) => OpChange): OpChange | undefined =>
  cells === undefined ? undefined : run(cells);

/** What an op on cells does, or nothing for an op that is not about cells. */
export const cellsChange = (doc: Node, op: PlainOp): OpChange | undefined => {
  if (op.op === "insert") return withCells(insertedIn(doc, op), (cells) => inserted(doc, { op, cells }));
  if (op.op === "replace") return withCells(namedCells(op.target), (cells) => replacedIn(doc, { op, cells }));
  if (op.op === "delete") return withCells(namedCells(op.target), (cells) => removedIn(doc, { op, cells }));
  if (op.op === "format") return withCells(namedCells(op.target), (cells) => formattedIn(doc, { op, cells }));
  if (op.op === "set") return withCells(setIn(doc, op), (cells) => setInCells(doc, { op, cells }));
  return undefined;
};
