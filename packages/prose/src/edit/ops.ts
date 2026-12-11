import type { Node } from "prosemirror-model";
import type { Change } from "./change.js";
import { inserted } from "./insert.js";
import { lossesOf } from "./losses.js";
import { removed } from "./remove.js";
import { replaced } from "./replace.js";
import type { EditOp } from "./types.js";

/** What one op does to a document. */
export const changeFor = (doc: Node, op: EditOp): Change => {
  if (op.op === "insert") return inserted(doc, op);
  if (op.op === "delete") return removed(doc, op);
  const change = replaced(doc, op);
  return { ...change, notices: [...change.notices, ...lossesOf(doc, change)] };
};
