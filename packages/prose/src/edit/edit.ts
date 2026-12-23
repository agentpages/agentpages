import type { Node } from "prosemirror-model";
import { unlessRefused } from "../model/refusal.js";
import { changesFor } from "./changes.js";
import { edited } from "./edited.js";
import type { EditResult, Edits } from "./types.js";

/**
 * Edits a document, every block of which has an id. Every target is looked for in the document as it is before the
 * first op, so that an op can neither see nor change what another one writes. Either every op is done or none.
 */
export const edit = (doc: Node, edits: Edits): EditResult => unlessRefused(changesFor(doc, edits), (changes) => edited(doc, { edits, changes }));
