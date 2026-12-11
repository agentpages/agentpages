import type { Node } from "prosemirror-model";

/** Some of a document. */
export interface Range {
  from: number;
  to: number;
}

/** Puts nodes in the place of some of a document. */
export interface Splice extends Range {
  nodes: readonly Node[];
}

/** What one op does, all positions being those before any op. */
export interface Change {
  /** What no other op may touch. */
  reach: readonly Range[];
  splices: readonly Splice[];
  notices: readonly string[];
}

/** A change of one range. */
export const changeOf = ({ from, to, nodes }: Splice, notices: readonly string[]): Change => ({
  reach: [{ from, to }],
  splices: [{ from, to, nodes }],
  notices,
});
