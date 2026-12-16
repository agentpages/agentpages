import { diffArrays } from "diff";
import type * as Y from "yjs";
import type { Rewritten } from "./again.js";
import { hunksBetween } from "./letters.js";
import type { Moves } from "./held.js";
import { piecesPut, piecesTaken } from "./moves.js";
import { lengthOf, lengthOfAll, type Piece } from "./pieces.js";
import { readingOf, type Token, tokensIn } from "./tokens.js";
import { hunksWritten } from "./writes.js";
import type { TextWrite } from "./writing.js";

const wordsOf = (tokens: readonly Token[]): string[] => tokens.filter((token) => "letter" in token).map((token) => readingOf(token.letter));

/** What makes a piece that begins at a place of the text another one: of its letters and atoms, all that both have stay. */
const pieceWrites = (text: Y.Text, { at, pieces: [before, after], remade }: { at: number; pieces: [Piece, Piece]; remade: Rewritten[] }): TextWrite[] => {
  const [was, now] = [tokensIn([before]), tokensIn([after])];
  const [wordsWas, wordsNow] = [wordsOf(was), wordsOf(now)];
  const hunks = hunksBetween(wordsWas, wordsNow);
  const [gone, come] = [was.length - wordsWas.length, now.length - wordsNow.length];
  if (gone !== come) hunks.push({ was: wordsWas.length, gone, now: wordsNow.length, come });
  return hunksWritten(text, { at, was, now, hunks, remade });
};

/** Some pieces that one list has and the other one not, or that both have. */
interface Part {
  count: number;
  added?: boolean;
  removed?: boolean;
}

/** What two lists of pieces have in the same order, and what only one of them has there. */
const partsIn = (was: readonly Piece[], now: readonly Piece[]): Part[] =>
  diffArrays(was.map(({ key }) => key), now.map(({ key }) => key));

/** The places of the blocks of text among some pieces. */
const textsIn = (pieces: readonly Piece[]): { at: number; key: string }[] =>
  pieces.flatMap((piece, at) => (piece.node.isTextblock ? [{ at, key: piece.key }] : []));

/** A part of the difference of two lists, and where it begins in each. */
export interface PlacedPart extends Part {
  added: boolean;
  removed: boolean;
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
const isInBoth = ({ added, removed }: PlacedPart): boolean => !added && !removed;

/** The places, in two lists of pieces, of the blocks of text that both have in the same order. */
const textsInBoth = (was: readonly Piece[], now: readonly Piece[]): [number, number][] => {
  const [before, after] = [textsIn(was), textsIn(now)];
  const parts = placed(diffArrays(before.map(({ key }) => key), after.map(({ key }) => key)));
  return parts.filter(isInBoth).flatMap((part) =>
    before.slice(part.was, part.was + part.count).flatMap(({ at }, offset) =>
      after.slice(part.now + offset, part.now + offset + 1).map((other): [number, number] => [at, other.at])));
};

/** What differs between two lists of pieces when the ones at some places of both stay, and between those as many as can. */
export const partsAround = ([was, now]: [readonly Piece[], readonly Piece[]], stay: readonly [number, number][]): PlacedPart[] => {
  let wasAt = 0;
  let nowAt = 0;
  const parts = stay.flatMap(([wasNext, nowNext]): Part[] => {
    const between = partsIn(was.slice(wasAt, wasNext), now.slice(nowAt, nowNext));
    wasAt = wasNext + 1;
    nowAt = nowNext + 1;
    return between.concat({ count: 1 });
  });
  return placed([...parts, ...partsIn(was.slice(wasAt), now.slice(nowAt))]);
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

/** What makes pieces that stay the ones they are now. */
export const keptWrites = (text: Y.Text, { at: start, was, now, moves: { remade } }: PieceChange): TextWrite[] => {
  let at = start;
  return now.flatMap((piece, offset) => {
    const writes = pieceWrites(text, { at, pieces: [was[offset] ?? piece, piece], remade });
    at += lengthOf(piece);
    return writes;
  });
};

/**
 * What makes pieces of a text others, so that whatever is the same stays what it is to Yjs. As many texts stay as can, and
 * the markers of tables go around them: a marker is one place, and a text has letters. All that goes is gone before
 * anything comes, so that no piece is there twice between two changes.
 */
export const piecesWrites = (text: Y.Text, { at: start, was, now, moves }: PieceChange): TextWrite[] => {
  const parts = partsAround([was, now], textsInBoth(was, now));
  const gone = parts.filter(({ removed }) => removed).toReversed();
  const places = placesOf(was, start);
  let at = start;
  return [
    ...gone.flatMap((part) => piecesTaken(text, [places[part.was] ?? start, was.slice(part.was, part.was + part.count), moves])),
    ...parts.filter(({ removed }) => !removed).flatMap((part) => {
      const [before, after] = [was.slice(part.was, part.was + part.count), now.slice(part.now, part.now + part.count)];
      const place = at;
      at += lengthOfAll(after);
      return part.added ? piecesPut(text, [place, after, moves]) : keptWrites(text, { at: place, was: before, now: after, moves });
    }),
  ];
};
