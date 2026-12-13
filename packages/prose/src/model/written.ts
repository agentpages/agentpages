import { diffArrays } from "diff";
import type * as Y from "yjs";
import { type Hunk, hunksBetween } from "./letters.js";
import type { Moves } from "./held.js";
import { piecesPut, piecesTaken } from "./moves.js";
import { lengthOf, lengthOfAll, type Piece } from "./pieces.js";
import { readingOf, type Token, tokensIn } from "./tokens.js";
import { hunksWritten } from "./writes.js";
import type { TextWrite } from "./writing.js";

const wordsOf = (tokens: readonly Token[]): string[] => tokens.flatMap((token) => ("letter" in token ? [readingOf(token.letter)] : []));

/** The marker of a piece that comes or goes after its letters, for only one of the two has one. */
const markerHunk = ([was, now]: [readonly Token[], readonly Token[]], [wasAt, nowAt]: [number, number]): Hunk[] => {
  const [gone, come] = [was.length - wasAt, now.length - nowAt];
  return gone === come ? [] : [{ was: wasAt, gone, now: nowAt, come }];
};

/** What makes a piece that begins at a place of the text another one: of its letters and atoms, all that both have stay. */
const pieceWrites = (text: Y.Text, [at, before, after]: [number, Piece, Piece]): TextWrite[] => {
  if (before.node.eq(after.node)) return [];
  const [was, now] = [tokensIn([before]), tokensIn([after])];
  const [wordsWas, wordsNow] = [wordsOf(was), wordsOf(now)];
  return hunksWritten(text, { at, was, now, hunks: hunksBetween(wordsWas, wordsNow).concat(markerHunk([was, now], [wordsWas.length, wordsNow.length])) });
};

/** Some pieces that one list has and the other one not, or that both have. */
interface Part {
  count: number;
  added?: boolean;
  removed?: boolean;
}

/** What two lists of pieces have in the same order, and what only one of them has there. */
const partsIn = (was: readonly Piece[], now: readonly Piece[]): Part[] =>
  was.length + now.length === 0 ? [] : diffArrays(was.map(({ key }) => key), now.map(({ key }) => key));

/** The places of the blocks of text among some pieces. */
const textsIn = (pieces: readonly Piece[]): number[] => [...pieces.keys()].filter((at) => pieces[at]?.node.isTextblock === true);

/** A part of the difference of two lists, and where it begins in each. */
export interface PlacedPart extends Part {
  was: number;
  now: number;
}

const placed = (parts: readonly Part[]): PlacedPart[] => {
  let [was, now] = [0, 0];
  return parts.map(({ count, added = false, removed = false }) => {
    const part = { count, added, removed, was, now };
    was += added ? 0 : count;
    now += removed ? 0 : count;
    return part;
  });
};

/** Whether both lists have a part. */
export const isInBoth = ({ added = false, removed = false }: Part): boolean => !added && !removed;

/** The places, in two lists of pieces, of the blocks of text that both have in the same order. */
const textsInBoth = (was: readonly Piece[], now: readonly Piece[]): [number, number][] => {
  const [before, after] = [textsIn(was), textsIn(now)];
  const parts = placed(diffArrays(before.map((at) => was[at]?.key), after.map((at) => now[at]?.key)));
  return parts.filter(isInBoth).flatMap((part) =>
    before.slice(part.was, part.was + part.count).map((at, offset): [number, number] => [at, after[part.now + offset] ?? 0]));
};

/** What differs between two lists of pieces when the ones at some places of both stay, and between those as many as can. */
export const partsAround = ([was, now]: [readonly Piece[], readonly Piece[]], stay: readonly [number, number][]): PlacedPart[] => {
  const ends = [...stay, [was.length, now.length]];
  let [wasAt, nowAt] = [0, 0];
  const parts = ends.map(([wasNext = 0, nowNext = 0]): Part[] => {
    const between = partsIn(was.slice(wasAt, wasNext), now.slice(nowAt, nowNext));
    [wasAt, nowAt] = [wasNext + 1, nowNext + 1];
    return wasNext < was.length ? between.concat({ count: 1 }) : between;
  });
  return placed(parts.flat());
};

/** What makes pieces that stay, and begin at a place of the text, the ones they are now. */
export const keptWrites = (text: Y.Text, [start, was, now]: [number, readonly Piece[], readonly Piece[]]): TextWrite[] => {
  let at = start;
  return now.flatMap((piece, offset) => {
    const writes = pieceWrites(text, [at, was[offset] ?? piece, piece]);
    at += lengthOf(piece);
    return writes;
  });
};

/** Where each of some pieces begins in a text. */
const placesOf = (pieces: readonly Piece[], start: number): number[] => {
  let at = start;
  return pieces.map((piece) => {
    const place = at;
    at += lengthOf(piece);
    return place;
  });
};

/** Some pieces that begin at a place of a text, and those that they are to be. */
export interface PieceChange {
  at: number;
  was: readonly Piece[];
  now: readonly Piece[];
  /** What goes from one place to another is noted here. */
  moves: Moves;
}

/**
 * What makes pieces of a text others, so that whatever is the same stays what it is to Yjs. As many texts stay as can, and
 * the markers of tables go around them: a marker is one place, and a text has letters. All that goes is gone before
 * anything comes, so that no piece is there twice between two changes.
 */
export const piecesWrites = (text: Y.Text, { at: start, was, now, moves }: PieceChange): TextWrite[] => {
  const parts = partsAround([was, now], textsInBoth(was, now));
  const gone = parts.filter(({ removed }) => removed === true).toReversed();
  const places = placesOf(was, start);
  let at = start;
  return [
    ...gone.flatMap((part) => piecesTaken(text, [places[part.was] ?? start, was.slice(part.was, part.was + part.count), moves])),
    ...parts.filter(({ removed }) => removed !== true).flatMap((part) => {
      const [before, after] = [was.slice(part.was, part.was + part.count), now.slice(part.now, part.now + part.count)];
      const place = at;
      at += lengthOfAll(after);
      return part.added === true ? piecesPut(text, [place, after, moves]) : keptWrites(text, [place, before, after]);
    }),
  ];
};
