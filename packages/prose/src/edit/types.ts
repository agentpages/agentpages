import type { DocOp } from "@agentpages/protocol";
import type { Transform } from "prosemirror-transform";
import type { ProseRefusal } from "../model/refusal.js";

export interface Edits {
  ops: readonly DocOp[];
  /** A number from 0 to 1, 1 excluded. */
  random: () => number;
}

export type EditResult =
  | {
      /** Every op at once, from the document that was edited. */
      transform: Transform;
      /** A line for each block that is new, changed or gone. */
      text: string;
      notices: string[];
      /** The files of the page that the pictures and charts it made or changed show. */
      files: string[];
    }
  | { refusal: ProseRefusal };
