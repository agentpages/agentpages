import { type Issue, problemOf } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { repairIds } from "../model/ids.js";
import { orRefusal, type ProseRefusal, Refused } from "../model/refusal.js";
import { changeLines } from "../read/lines.js";
import { applied, clashIn } from "./apply.js";
import type { OpChange } from "./change.js";
import { changeFor } from "./ops.js";
import type { EditResult, Edits } from "./types.js";

interface Made {
  changes: OpChange[];
  refused: (ProseRefusal & { opIndex: number })[];
}

const madeOf = (doc: Node, ops: Edits["ops"]): Made => {
  const made: Made = { changes: [], refused: [] };
  for (const [opIndex, op] of ops.entries()) {
    const change = orRefusal(() => changeFor(doc, op));
    if ("refusal" in change) made.refused.push({ ...change.refusal, opIndex });
    else made.changes.push(change);
  }
  return made;
};

/** What is wrong with every op that cannot be made, as one refusal with the code of the first. */
const refusalOf = (refused: Made["refused"]): ProseRefusal | undefined => {
  const [first, ...rest] = refused;
  if (first === undefined) return undefined;
  const issueOf = ({ opIndex, message }: Made["refused"][number]): Issue => ({ path: ["ops", opIndex], message });
  const current = [...new Set(refused.flatMap((one) => (one.current === undefined ? [] : [one.current])))].join("\n\n");
  return { ...first, message: problemOf([issueOf(first), ...rest.map(issueOf)]).message, ...(current !== "" && { current }) };
};

const clashRefusal = ([first, second]: [number, number]): ProseRefusal => {
  const message = `ops[${String(first)}] and ops[${String(second)}] change the same words or blocks. Make them one op.`;
  return { ...new Refused("overlap", { message }).refusal, opIndex: second };
};

const NO_CHANGE = new Refused("no_change", { message: "This changes nothing: the document says already what you send. If that is what you want, it is done." }).refusal;

/**
 * Edits a document, every block of which has an id. Every target is looked for in the document as it is before the
 * first op, so that an op can neither see nor change what another one writes. Either every op is done or none.
 */
export const edit = (doc: Node, { ops, random }: Edits): EditResult => {
  const { changes, refused } = madeOf(doc, ops);
  const refusal = refusalOf(refused);
  if (refusal !== undefined) return { refusal };
  const clash = clashIn(changes);
  if (clash !== undefined) return { refusal: clashRefusal(clash) };
  const transform = applied(doc, changes);
  repairIds(transform, random);
  if (transform.doc.eq(doc)) return { refusal: NO_CHANGE };
  const notices = new Set(changes.flatMap((change) => change.notices));
  return { transform, text: changeLines(doc, transform.doc), notices: [...notices] };
};
