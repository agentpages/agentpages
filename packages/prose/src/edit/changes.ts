import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { Naming } from "../model/ids.js";
import { blocksOf, idOf } from "../model/places.js";
import { orRefusal, type ProseRefusal } from "../model/refusal.js";
import type { OpChange } from "./change.js";
import { identified } from "./footnotes.js";
import { lossesOf } from "./losses.js";
import { changeFor } from "./ops.js";
import type { Edits } from "./types.js";

const changeOfOp = (doc: Node, { op, naming }: { op: DocOp; naming: Naming }): OpChange => {
  const change = identified(changeFor(doc, op), naming);
  return op.op === "replace" ? { ...change, notices: [...change.notices, ...lossesOf(doc, change)] } : change;
};

/** What every op does to a document, or why one cannot be done. */
export const changesFor = (doc: Node, { ops, random }: Pick<Edits, "ops" | "random">): OpChange[] | { refusal: ProseRefusal } => {
  const changes: OpChange[] = [];
  const naming = { taken: new Set<unknown>(blocksOf(doc).map(({ node }) => idOf(node))), random };
  for (const op of ops) {
    const change = orRefusal(() => changeOfOp(doc, { op, naming }));
    if ("refusal" in change) return { refusal: { ...change.refusal, opIndex: changes.length } };
    changes.push(change);
  }
  return changes;
};
