import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { OpChange } from "./change.js";
import { formatted } from "./format.js";
import { joined, split } from "./halves.js";
import { inserted } from "./insert.js";
import { moved } from "./move.js";
import { removed } from "./remove.js";
import { replaced } from "./replace.js";
import { set } from "./set.js";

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

/** What an op that is not about cells does to a document. */
export const plainChange = <O extends DocOp["op"]>(doc: Node, op: Extract<DocOp, { op: O }>): OpChange => OPS[op.op](doc, op);
