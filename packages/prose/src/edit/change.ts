import { Fragment, type Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import type { Written } from "../markdown/parse.js";
import { isFootnote } from "../model/places.js";

/** Some of a document. */
export interface LetterRange {
  from: number;
  to: number;
}

/** Puts something in the place of some of a document. */
export interface Splice extends LetterRange {
  content: Fragment;
}

/** What one op does, all positions being those before any op. */
export interface OpChange {
  /** What no other op may touch. */
  reach: readonly LetterRange[];
  splices: readonly Splice[];
  /** What it does without moving a word, which comes first. */
  restyle?: (edit: Transform) => void;
  notices: readonly string[];
}

/** A change of one range. */
export const changeOf = ({ from, to, content }: Splice, notices: readonly string[]): OpChange => ({
  reach: [{ from, to }],
  splices: [{ from, to, content }],
  notices,
});

/** What is written: the text, and the footnotes of it. */
export const partsOf = ({ blocks }: Pick<Written, "blocks">): { text: Node[]; notes: Node[] } => {
  const start = blocks.findIndex(isFootnote);
  return start === -1 ? { text: [...blocks], notes: [] } : { text: blocks.slice(0, start), notes: blocks.slice(start) };
};

/** A change that writes text in one place, and the footnotes of it at the end of the document. */
export const withNotes = (change: OpChange, { doc, notes }: { doc: Node; notes: readonly Node[] }): OpChange =>
  notes.length === 0 ? change : { ...change, splices: [...change.splices, { from: doc.content.size, to: doc.content.size, content: Fragment.from(notes) }] };
