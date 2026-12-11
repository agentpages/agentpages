import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { Random } from "../model/ids.js";
import { orRefusal, type ProseRefusal } from "../model/refusal.js";
import type { OpChange } from "./change.js";
import { identified } from "./footnotes.js";
import { lossesOf } from "./losses.js";
import { changeFor } from "./ops.js";
import type { Edits } from "./types.js";

const changeOfOp = (doc: Node, { op, random }: { op: DocOp; random: Random }): OpChange => {
  const change = identified(doc, { change: changeFor(doc, op), random });
  return op.op === "replace" ? { ...change, notices: [...change.notices, ...lossesOf(doc, change)] } : change;
};

/** What every op does to a document, or why one cannot be done. */
export const changesFor = (doc: Node, { ops, random }: Pick<Edits, "ops" | "random">): OpChange[] | { refusal: ProseRefusal } => {
  const changes: OpChange[] = [];
  for (const op of ops) {
    const change = orRefusal(() => changeOfOp(doc, { op, random }));
    if ("refusal" in change) return { refusal: { ...change.refusal, opIndex: changes.length } };
    changes.push(change);
  }
  return changes;
};
