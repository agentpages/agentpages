import type { Node } from "prosemirror-model";
import { named } from "../markdown/naming.js";
import { changeLines } from "../read/lines.js";
import { changesFor } from "./changes.js";
import { refusalFor } from "./checks.js";
import { outcomeOf } from "./outcome.js";
import { settled } from "./references.js";
import type { EditResult, Edits } from "./types.js";
import { filesShown } from "./visuals.js";
import { changedBy } from "./whole.js";

/**
 * Edits a document, every block of which has an id. Every target is looked for in the document as it is before the
 * first op, so that an op can neither see nor change what another one writes. Either every op is done or none.
 */
export const edit = (doc: Node, edits: Edits): EditResult => {
  const { random, names, suggest = false } = edits;
  const changes = changesFor(doc, edits);
  if ("refusal" in changes) return changes;
  const plain = changedBy(doc, { changes, random });
  const settling = settled(plain, { was: doc, names });
  const { doc: asked } = plain;
  const { transform, says, told } = outcomeOf(plain, edits);
  const refusal = refusalFor(doc, { edits, changes, asked, made: transform.doc });
  if (refusal !== undefined) return { refusal };
  const notices = new Set([...changes.flatMap((change) => change.notices), ...settling, ...told]);
  return { transform, says, text: named(changeLines(doc, transform.doc), names), notices: [...notices], files: filesShown(doc, { now: asked, suggest }) };
};
