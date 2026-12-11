import type { Node } from "prosemirror-model";
import { named } from "../markdown/naming.js";
import { orRefusal, type ProseRefusal, Refused } from "../model/refusal.js";
import { changeLines } from "../read/lines.js";
import { applied, clashIn } from "./apply.js";
import { changesFor } from "./changes.js";
import { everyPlace, type Aimed, sentRefusal } from "./places.js";
import { settled } from "./references.js";
import { repaired } from "./tables/repair.js";
import type { EditResult, Edits } from "./types.js";

const clashRefusal = ([first, second]: [number, number]): ProseRefusal => {
  const message = `Ops ${String(first)} and ${String(second)} change the same words or blocks. Make them one op, or send one after the other.`;
  return { ...new Refused("overlap", { message }).refusal, opIndex: second };
};

const done = (doc: Node, { placed, random, names }: Omit<Edits, "ops"> & { placed: readonly Aimed[] }): EditResult => {
  const changes = changesFor(doc, { ops: placed.map(({ op }) => op), random });
  if ("refusal" in changes) return sentRefusal(changes.refusal, { placed, names });
  const clash = clashIn(changes);
  if (clash !== undefined) return sentRefusal(clashRefusal(clash), { placed, names });
  const transform = applied(doc, changes);
  repaired(transform, { random });
  const notices = new Set([...changes.flatMap((change) => change.notices), ...settled(transform, { was: doc, names })]);
  if (transform.doc.eq(doc)) notices.add("Nothing changed.");
  return { transform, text: named(changeLines(doc, transform.doc), names), notices: [...notices] };
};

/**
 * Edits a document, every block of which has an id. Every target is looked for in the document as it is before the
 * first op, so that an op can neither see nor change what another one writes. Either every op is done or none.
 */
export const edit = (doc: Node, { ops, random, names }: Edits): EditResult => {
  const placed = orRefusal(() => everyPlace(doc, { ops, names }));
  return "refusal" in placed ? placed : done(doc, { placed, random, names });
};
