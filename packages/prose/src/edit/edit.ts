import type { Node } from "prosemirror-model";
import { named, refusalNamed } from "../markdown/naming.js";
import { type ProseRefusal, Refused } from "../model/refusal.js";
import { changeLines } from "../read/lines.js";
import { clashIn } from "./apply.js";
import { changesFor } from "./changes.js";
import { settled } from "./references.js";
import type { EditResult, Edits } from "./types.js";
import { filesShown, visualRefusal } from "./visuals.js";
import { changedBy } from "./whole.js";

const clashRefusal = ([first, second]: [number, number]): ProseRefusal => {
  const message = `ops[${String(first)}] and ops[${String(second)}] change the same words or blocks. Make them one op, or send one after the other.`;
  return { ...new Refused("overlap", { message }).refusal, opIndex: second };
};

const NO_CHANGE = new Refused("no_change", { message: "This changes nothing: the document says already what you send. If that is what you want, it is done." }).refusal;

/**
 * Edits a document, every block of which has an id. Every target is looked for in the document as it is before the
 * first op, so that an op can neither see nor change what another one writes. Either every op is done or none.
 */
export const edit = (doc: Node, { ops, random, names }: Edits): EditResult => {
  const changes = changesFor(doc, { ops, random, names });
  if ("refusal" in changes) return { refusal: refusalNamed(changes.refusal, names) };
  const clash = clashIn(changes);
  if (clash !== undefined) return { refusal: clashRefusal(clash) };
  const transform = changedBy(doc, { changes, random });
  const broken = visualRefusal(doc, transform.doc);
  if (broken !== undefined) return { refusal: broken };
  const notices = new Set([...changes.flatMap((change) => change.notices), ...settled(transform, { was: doc, names })]);
  if (transform.doc.eq(doc)) return { refusal: NO_CHANGE };
  return { transform, text: named(changeLines(doc, transform.doc), names), notices: [...notices], files: filesShown(doc, transform.doc) };
};
