import type { Fragment } from "prosemirror-model";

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
  notices: readonly string[];
}

/** A change of one range. */
export const changeOf = ({ from, to, content }: Splice, notices: readonly string[]): OpChange => ({
  reach: [{ from, to }],
  splices: [{ from, to, content }],
  notices,
});
