import type { DocOp, DocTarget } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { blocksOf } from "../../model/places.js";
import { Refused } from "../../model/refusal.js";
import type { OpChange } from "../change.js";
import { hitOf } from "../target.js";
import { cellsChanged, type OnCells } from "./ops.js";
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
  const [table = "", ...more] = target.blocks;
  if (more.length > 0) throw new Refused("wrong_target", { message: "`row` and `col` are of one table. Send its id alone in `blocks`." });
  return { table, ...(target.row === undefined ? {} : { row: target.row }), ...(target.col === undefined ? {} : { col: target.col }) };
};

/** The whole table that an op sets, or inserts rows at the start or end of. */
const tableInside = (doc: Node, op: OnCells["op"]): TableCells | undefined => {
  if (op.op === "set") return cellQuoted(doc, op) ?? wholeTable(doc, op.target);
  return op.op === "insert" && (op.side === "start" || op.side === "end") ? wholeTable(doc, op.at) : undefined;
};

/** The cells an op is about, if it is about cells. */
const cellsOf = (doc: Node, op: DocOp): OnCells | undefined => {
  if (op.op === "split" || op.op === "join" || op.op === "move") return undefined;
  const cells = namedCells(op.op === "insert" ? op.at : op.target) ?? tableInside(doc, op);
  return cells === undefined ? undefined : { op, cells };
};

/** What an op on cells does, or nothing for an op that is not about cells. */
export const cellsChange = (doc: Node, op: DocOp): OpChange | undefined => {
  const onCells = cellsOf(doc, op);
  return onCells === undefined ? undefined : cellsChanged(doc, onCells);
};
