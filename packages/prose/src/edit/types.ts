import type { DocContent, DocOp, DocTarget } from "@agentpages/protocol";
import type { Transform } from "prosemirror-transform";
import type { Refusal } from "../model/refusal.js";

/** What an op is about: quoted words, whole blocks, or the document. */
export type Target = DocTarget;

export type Side = Extract<DocOp, { op: "insert" }>["side"];

/** Markdown is read. Text is taken as it is. */
export type Content = DocContent;

/** Needed to replace or delete whole blocks, unless they are pending or empty: the hash of each, as read, or force. */
export type Guard = Pick<Extract<DocOp, { op: "replace" }>, "ifHash" | "force">;

/**
 * - `insert`: `text` next to or into words goes in line. `markdown` is blocks of their own, before or after the block
 *   with the words. `end` of a heading is the end of its section, and of an item or a quote the end of what it holds.
 * - `replace`: `text` changes only the letters that differ, and keeps the style of those around. `markdown` writes
 *   the words or blocks anew.
 * - `delete`: words that are all of a block go with the block.
 */
export type EditOp = DocOp;

export interface Edits {
  ops: readonly EditOp[];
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
  | { refusal: Refusal };
