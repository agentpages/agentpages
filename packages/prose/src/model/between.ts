import type { Fragment, Node } from "prosemirror-model";

/** Where two contents differ: where that begins in both, and where it ends in each. */
export interface Difference {
  start: number;
  was: number;
  now: number;
}

/** What differs between two contents, or null when they are the same. */
export const differenceOf = (was: Fragment, now: Fragment): Difference | null => {
  const end = was.findDiffEnd(now);
  if (end === null) return null;
  const start = Number(was.findDiffStart(now));
  const overlap = Math.max(0, start - Math.min(end.a, end.b));
  return { start, was: end.a + overlap, now: end.b + overlap };
};

/** The block a position is in, or the one after it. */
export const blockAt = (doc: Node, pos: number): number => doc.resolve(pos).index(0);

/** The block after the one a position is in, or after the one before it. */
export const blockAfter = (doc: Node, pos: number): number => {
  const resolved = doc.resolve(pos);
  return resolved.depth === 0 ? resolved.index(0) : resolved.index(0) + 1;
};

/** Blocks of two documents that differ: how many come before them in both, and which they are in each. */
export interface Between {
  first: number;
  blocks: [was: readonly Node[], now: readonly Node[]];
}

/** The blocks from the first that two documents differ in to the last. */
export const blocksBetween = (was: Node, now: Node): Between | null => {
  const difference = differenceOf(was.content, now.content);
  if (difference === null) return null;
  const first = blockAt(was, difference.start);
  return { first, blocks: [was.children.slice(first, blockAfter(was, difference.was)), now.children.slice(first, blockAfter(now, difference.now))] };
};
