import type { Node } from "prosemirror-model";
import { named } from "../markdown/naming.js";
import { changeLines } from "../read/lines.js";
import type { OpChange } from "./change.js";
import { refusalFor } from "./checks.js";
import { outcomeOf } from "./outcome.js";
import { settled } from "./references.js";
import type { EditResult, Edits } from "./types.js";
import { filesShown } from "./visuals.js";
import { changedBy } from "./whole.js";

/** What changes that can all be made do to a document, or why the outcome is refused. */
export const edited = (doc: Node, { edits, changes }: { edits: Edits; changes: OpChange[] }): EditResult => {
  const { random, names } = edits;
  const plain = changedBy(doc, { changes, random });
  const settling = settled(plain, { was: doc, names });
  const { doc: asked } = plain;
  const { transform, says, told } = outcomeOf(plain, edits);
  const refusal = refusalFor(doc, { edits, changes, asked, made: transform.doc });
  if (refusal !== undefined) return { refusal };
  const notices = new Set([...changes.flatMap((change) => change.notices), ...settling, ...told]);
  return { transform, says, text: named(changeLines(doc, transform.doc), names), notices: [...notices], files: filesShown(doc, { ...edits, now: asked }) };
};
