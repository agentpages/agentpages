import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { OpChange } from "./change.js";
import { inserted } from "./insert.js";
import { lossesOf } from "./losses.js";
import { removed } from "./remove.js";
import { replaced } from "./replace.js";

/** What one op does to a document. */
export const changeFor = (doc: Node, op: DocOp): OpChange => {
  if (op.op === "insert") return inserted(doc, op);
  if (op.op === "delete") return removed(doc, op);
  const change = replaced(doc, op);
  return { ...change, notices: [...change.notices, ...lossesOf(doc, change)] };
};
