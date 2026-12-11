import type { Fragment } from "prosemirror-model";

/** Some of a document. */
export interface Range {
  from: number;
  to: number;
}

/** Puts something in the place of some of a document. */
export interface Splice extends Range {
  content: Fragment;
}

/** What one op does, all positions being those before any op. */
export interface Change {
  /** What no other op may touch. */
  reach: readonly Range[];
  splices: readonly Splice[];
  notices: readonly string[];
}

/** A change of one range. */
export const changeOf = ({ from, to, content }: Splice, notices: readonly string[]): Change => ({
  reach: [{ from, to }],
  splices: [{ from, to, content }],
  notices,
});
