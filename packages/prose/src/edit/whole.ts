import type { Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import { applied } from "./apply.js";
import { complete } from "./complete.js";
import { type Changing, identifiedIn } from "./naming.js";

/** Applies the changes of every op. Each block and cell of the result has an id of its own. */
export const changedBy = (doc: Node, { changes, random }: Changing): Transform => {
  const transform = applied(doc, identifiedIn(doc, { changes, random }));
  complete(transform, random);
  return transform;
};
