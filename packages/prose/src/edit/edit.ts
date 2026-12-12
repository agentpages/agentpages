import type { Node } from "prosemirror-model";
import { type ProseRefusal, Refused } from "../model/refusal.js";
import { changeLines } from "../read/lines.js";
import { applied, clashIn } from "./apply.js";
import { complete } from "./complete.js";
import { changesFor } from "./changes.js";
import { namedIn } from "./naming.js";
import { settled } from "./references.js";
import type { EditResult, Edits } from "./types.js";
import { filesShown, visualRefusal } from "./visuals.js";

const clashRefusal = ([first, second]: [number, number]): ProseRefusal => {
  const message = `Ops ${String(first)} and ${String(second)} change the same words or blocks. Make them one op, or send one after the other.`;
  return { ...new Refused("overlap", { message }).refusal, opIndex: second };
};

/**
 * Edits a document, every block of which has an id. Every target is looked for in the document as it is before the
 * first op, so that an op can neither see nor change what another one writes. Either every op is done or none.
 */
export const edit = (doc: Node, { ops, random }: Edits): EditResult => {
  const changes = changesFor(doc, { ops, random });
  if ("refusal" in changes) return changes;
  const clash = clashIn(changes);
  if (clash !== undefined) return { refusal: clashRefusal(clash) };
  const transform = applied(doc, namedIn(doc, { changes, random }));
  complete(transform, random);
  const broken = visualRefusal(doc, transform.doc);
  if (broken !== undefined) return { refusal: broken };
  const notices = new Set([...changes.flatMap((change) => change.notices), ...settled(transform, doc)]);
  if (transform.doc.eq(doc)) notices.add("Nothing changed.");
  return { transform, text: changeLines(doc, transform.doc), notices: [...notices], files: filesShown(doc, transform.doc) };
};
