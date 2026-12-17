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

/** An op that changes the document itself, and is no decision on what someone suggests. */
export type PlainOp = Exclude<DocOp, { suggestion: string }>;

const OPS: { readonly [O in PlainOp["op"]]: (doc: Node, op: Extract<PlainOp, { op: O }>) => OpChange } = {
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
export const plainChange = <O extends PlainOp["op"]>(doc: Node, op: Extract<PlainOp, { op: O }>): OpChange => OPS[op.op](doc, op);
