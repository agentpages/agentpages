import type { DocNames, DocOp } from "@agentpages/protocol";
import type { Transform } from "prosemirror-transform";
import type { ProseRefusal } from "../model/refusal.js";
import type { Author } from "../review/marks.js";

export interface Edits {
  ops: readonly DocOp[];
  /** Who edits: what they change of another's suggestion is refused. */
  by: Author;
  /** Whether the edit is made as a suggestion of its author. */
  suggest?: boolean;
  /** A number from 0 to 1, 1 excluded. */
  random: () => number;
  /** What the chips that the ops write may name. */
  names: DocNames;
}

/** What the steps of an edit say: what the words are then, which letters come and go, or which go by a decision on a suggestion. */
export type EditSays = "words" | "letters" | "decision";

/** What the ops of an edit did, or what they are as a suggestion. */
export interface EditMade {
  /** Every op at once, from the document that was edited. */
  transform: Transform;
  says: EditSays;
  /** A line for each block that is new, changed or gone. */
  text: string;
  notices: string[];
  /** The files of the page that the pictures and charts it made or changed show. */
  files: string[];
}

export type EditResult = EditMade | { refusal: ProseRefusal };
