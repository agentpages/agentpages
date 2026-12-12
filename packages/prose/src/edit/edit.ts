import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { repairIds } from "../model/ids.js";
import { orRefusal, type ProseRefusal, Refused } from "../model/refusal.js";
import { changeLines } from "../read/lines.js";
import { applied, clashIn } from "./apply.js";
import type { OpChange } from "./change.js";
import { changeFor } from "./ops.js";
import type { EditResult, Edits } from "./types.js";

const changesFor = (doc: Node, ops: readonly DocOp[]): OpChange[] | { refusal: ProseRefusal } => {
  const changes: OpChange[] = [];
  for (const op of ops) {
    const change = orRefusal(() => changeFor(doc, op));
    if ("refusal" in change) return { refusal: { ...change.refusal, opIndex: changes.length } };
    changes.push(change);
  }
  return changes;
};

const clashRefusal = ([first, second]: [number, number]): ProseRefusal => {
  const message = `Ops ${String(first)} and ${String(second)} change the same words or blocks. Make them one op.`;
  return { ...new Refused("overlap", { message }).refusal, opIndex: second };
};

/**
 * Edits a document, every block of which has an id. Every target is looked for in the document as it is before the
 * first op, so that an op can neither see nor change what another one writes. Either every op is done or none.
 */
export const edit = (doc: Node, { ops, random }: Edits): EditResult => {
  const changes = changesFor(doc, ops);
  if ("refusal" in changes) return changes;
  const clash = clashIn(changes);
  if (clash !== undefined) return { refusal: clashRefusal(clash) };
  const transform = applied(doc, changes);
  repairIds(transform, random);
  const notices = new Set(changes.flatMap((change) => change.notices));
  if (transform.doc.eq(doc)) notices.add("Nothing changed.");
  return { transform, text: changeLines(doc, transform.doc), notices: [...notices] };
};
