import { diffArrays } from "diff";
import type * as Y from "yjs";
import type { Rewritten } from "./again.js";
import { hunksBetween } from "./letters.js";
import { type Moves, piecesPut, piecesTaken } from "./moves.js";
import { lengthOf, lengthOfAll, type Piece } from "./pieces.js";
import { readingOf, type Token, tokensIn } from "./tokens.js";
import { hunksWritten } from "./writes.js";
import type { TextWrite } from "./writing.js";

const wordsOf = (tokens: readonly Token[]): string[] => tokens.flatMap((token) => ("letter" in token ? [readingOf(token.letter)] : []));

/** What makes a piece that begins at a place of the text another one: of its letters and atoms, all that both have stay. */
const pieceWrites = (text: Y.Text, { at, pieces: [before, after], remade }: { at: number; pieces: [Piece, Piece]; remade: Rewritten[] }): TextWrite[] => {
  if (before.node.eq(after.node)) return [];
  const [was, now] = [tokensIn([before]), tokensIn([after])];
  return hunksWritten(text, { at, was, now, hunks: hunksBetween(wordsOf(was), wordsOf(now)), remade });
};

/** Some pieces that one list has and the other one not, or that both have. */
interface Part {
  count: number;
  added?: boolean;
  removed?: boolean;
}

const partsIn = (was: readonly Piece[], now: readonly Piece[]): Part[] =>
  was.length + now.length === 0 ? [] : diffArrays(was.map(({ key }) => key), now.map(({ key }) => key));

/** The places of the blocks of text among some pieces. */
const textsIn = (pieces: readonly Piece[]): number[] => [...pieces.keys()].filter((at) => pieces[at]?.node.isTextblock === true);

/** A part of the difference of two lists, and where it begins in each. */
interface PlacedPart extends Part {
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

const isInBoth = ({ added = false, removed = false }: Part): boolean => !added && !removed;

/** The places, in two lists of pieces, of the blocks of text that both have in the same order. */
const textsInBoth = (was: readonly Piece[], now: readonly Piece[]): [number, number][] => {
  const [before, after] = [textsIn(was), textsIn(now)];
  const parts = placed(diffArrays(before.map((at) => was[at]?.key), after.map((at) => now[at]?.key)));
  return parts.filter(isInBoth).flatMap((part) =>
    before.slice(part.was, part.was + part.count).map((at, offset): [number, number] => [at, after[part.now + offset] ?? 0]));
};

/**
 * What differs between two lists of pieces. As many texts stay as can, and the markers of tables go around them: a
 * marker is one place, and a text has letters.
 */
const partsBetween = (was: readonly Piece[], now: readonly Piece[]): PlacedPart[] => {
  const ends = [...textsInBoth(was, now), [was.length, now.length]];
  let [wasAt, nowAt] = [0, 0];
  const parts = ends.map(([wasNext = 0, nowNext = 0]): Part[] => {
    const between = partsIn(was.slice(wasAt, wasNext), now.slice(nowAt, nowNext));
    [wasAt, nowAt] = [wasNext + 1, nowNext + 1];
    return wasNext < was.length ? between.concat({ count: 1 }) : between;
  });
  return placed(parts.flat());
};

/** Some pieces that begin at a place of a text, and those that they are to be. */
interface Change {
  at: number;
  was: readonly Piece[];
  now: readonly Piece[];
  /** What goes from one place to another is noted here. */
  moves: Moves;
}

/** What makes pieces that stay the ones they are now. */
const keptWrites = function* (text: Y.Text, { at: start, was, now, moves: { remade } }: Change): Generator<TextWrite> {
  let at = start;
  for (const [offset, piece] of now.entries()) {
    yield* pieceWrites(text, { at, pieces: [was[offset] ?? piece, piece], remade });
    at += lengthOf(piece);
  }
};

/** What makes pieces of a text others, so that whatever is the same stays what it is to Yjs. */
export const piecesWrites = function* (text: Y.Text, { at: start, was, now, moves }: Change): Generator<TextWrite> {
  let at = start;
  for (const part of partsBetween(was, now)) {
    const [before, after] = [was.slice(part.was, part.was + part.count), now.slice(part.now, part.now + part.count)];
    if (part.removed === true) yield* piecesTaken(text, [at, before, moves]);
    else if (part.added === true) yield* piecesPut(text, [at, after, moves]);
    else yield* keptWrites(text, { at, was: before, now: after, moves });
    at += part.removed === true ? 0 : lengthOfAll(after);
  }
};
