import type { DocOp, DocTarget } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { blocksOf } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import type { OpChange } from "./change.js";
import { formatted } from "./format.js";
import { joined, split } from "./halves.js";
import { inserted } from "./insert.js";
import { moved } from "./move.js";
import { removed } from "./remove.js";
import { replaced } from "./replace.js";
import { set } from "./set.js";
import { hitOf } from "./target.js";
import { cellsChanged, type OnCells } from "./tables/ops.js";
import { type TableCells, wholeTable } from "./tables/place.js";

const OPS: { readonly [O in DocOp["op"]]: (doc: Node, op: Extract<DocOp, { op: O }>) => OpChange } = {
  insert: inserted,
  replace: replaced,
  delete: removed,
  move: moved,
  set,
  format: formatted,
  split,
  join: joined,
};

const plainChange = <O extends DocOp["op"]>(doc: Node, op: Extract<DocOp, { op: O }>): OpChange => OPS[op.op](doc, op);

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

/** The cells an op is about, if it is about cells. */
const cellsOf = (doc: Node, op: DocOp): OnCells | undefined => {
  if (op.op === "split" || op.op === "join") return undefined;
  const target = op.op === "insert" || op.op === "move" ? op.at : op.target;
  const named = namedCells(target);
  if (op.op === "move") {
    if (named !== undefined) throw new Refused("wrong_target", { message: "Blocks cannot go into a table. Insert their words into a cell." });
    return undefined;
  }
  const isInside = op.op === "set" || (op.op === "insert" && (op.side === "start" || op.side === "end"));
  const cells = named ?? (op.op === "set" ? cellQuoted(doc, op) : undefined) ?? (isInside ? wholeTable(doc, target) : undefined);
  return cells === undefined ? undefined : { op, cells };
};

/** What one op does to a document. */
export const changeFor = (doc: Node, op: DocOp): OpChange => {
  const onCells = cellsOf(doc, op);
  return onCells === undefined ? plainChange(doc, op) : cellsChanged(doc, onCells);
};
