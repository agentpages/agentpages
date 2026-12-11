import type { DocOp } from "@agentpages/protocol";
import type { Transform } from "prosemirror-transform";
import type { ProseRefusal } from "../model/refusal.js";

export type Side = Extract<DocOp, { op: "insert" }>["side"];

/** Needed to replace or delete whole blocks, unless they are pending or empty: the hash of each, as read, or force. */
export type Guard = Pick<Extract<DocOp, { op: "replace" }>, "ifHash" | "force">;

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
    }
  | { refusal: ProseRefusal };
