import type { Node } from "prosemirror-model";
import { lengthOf, piecesOf } from "./pieces.js";
import type { Cover } from "./schema.js";
import { coversOf, isSameCover, type Spanned, spansOn } from "./spans.js";

/** The spans that each place of some blocks should have: those of its letter or its marker. */
export const wantedIn = (blocks: readonly Node[]): Spanned[] =>
  piecesOf(blocks).flatMap((piece) => {
    const letters: Spanned[] = piece.node.children.flatMap(({ marks, nodeSize }) => Array.from({ length: nodeSize }, () => spansOn(marks)));
    return letters.concat(Array.from({ length: lengthOf(piece) - letters.length }, () => coversOf(piece.node)));
  });

/** Tells of a span whether it is a thread that nothing in a document has. */
export const isThreadLaterThan = ({ children }: Node): ((cover: Cover) => boolean) => {
  const had = wantedIn(children).flat();
  return (cover) => cover.kind === "comment" && !had.some((each) => isSameCover(each, cover));
};

/** Which blocks, rows and cells have threads, in their order. */
export const threadHomesIn = (blocks: readonly Node[]): string =>
  JSON.stringify(piecesOf(blocks).map(({ key, node }) => [key, coversOf(node).filter(({ kind }) => kind === "comment")]).filter(([, threads]) => threads?.length !== 0));

export const hasSpan = (blocks: readonly Node[]): boolean => wantedIn(blocks).some((covers) => covers.length > 0);
