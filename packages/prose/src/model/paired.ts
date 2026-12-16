import { keyOf, type Rewritten } from "./again.js";
import type * as Y from "yjs";
import { trimmed } from "./letters.js";
import type { HeldPiece, Moves } from "./held.js";
import type { Piece } from "./pieces.js";
import { byKey } from "./ranges.js";
import { isSame, sizeIn, sizeOf, type Token, tokensIn } from "./tokens.js";

/** The places of a piece that those of its copy are: those at its start and at its end that read the same. */
const originalsOf = (was: HeldPiece, now: Piece): (Y.ID | undefined)[] => {
  const tokens: [Token[], Token[]] = [tokensIn([was.piece]), tokensIn([now])];
  const differs = trimmed(tokens, isSame)({ was: 0, gone: tokens[0].length, now: 0, come: tokens[1].length });
  const [start, end] = [sizeIn(tokens[1].slice(0, differs.now)), sizeIn(tokens[1].slice(differs.now + differs.come))];
  const size = sizeIn(tokens[1]);
  return Array.from({ length: size }, (_, at) => (at < start ? was.ids[at] : at < size - end ? undefined : was.ids[at + was.ids.length - size]));
};

const pairsOf = (was: HeldPiece, now: HeldPiece): Rewritten[] => {
  const originals = originalsOf(was, now.piece);
  return now.ids.flatMap((id, at): Rewritten[] => {
    const original = originals[at];
    return original === undefined ? [] : [{ now: id, was: original }];
  });
};

/** Whether a piece is the beginning or the end of a table. Of a table that moves by rows they are new ones: the Store takes the old away with the last row. */
const isAround = ({ node }: Piece): boolean => ["table", "end"].includes(node.type.name);

/** The places of pieces that come into a text, each with the one that it is written again for. */
export const againIn = (pieces: readonly Piece[], { before }: Moves): Token[] =>
  pieces.flatMap((piece) => {
    const [tokens, was] = [tokensIn([piece]), isAround(piece) ? undefined : before?.get(piece.key)];
    if (was === undefined) return tokens;
    const originals = originalsOf(was, piece);
    let at = 0;
    for (const token of tokens) {
      token.again = originals[at];
      at += sizeOf(token);
    }
    return tokens;
  });

/** The marker that a piece ends with, or is. It stays when letters of the piece change. */
const markOf = ({ ids }: HeldPiece): string | undefined => ids.slice(-1).map(keyOf)[0];

/** Those of some pieces that are not among others. */
const without = (some: readonly HeldPiece[], others: readonly HeldPiece[]): HeldPiece[] => {
  const marks = new Set(others.map(markOf));
  return some.filter((held) => !marks.has(markOf(held)));
};

/**
 * What the text held before a change and not after it, each with what it holds as the same piece since, first to last.
 * Two blocks may have one id until the Store gives one of them another.
 */
const pairedIn = ({ gone, come }: Moves): [HeldPiece, HeldPiece][] => {
  const left = byKey(without(gone, come), ({ piece }) => piece.key);
  return without(come, gone).flatMap((now): [HeldPiece, HeldPiece][] => {
    const was = left.get(now.piece.key)?.shift();
    return was === undefined ? [] : [[was, now]];
  });
};

/** The letters, atoms and markers that a change took out and put in again, which is all Yjs knows of a move or of another day for a date. */
export const movedIn = (moves: Moves): Rewritten[] =>
  moves.remade.concat(pairedIn(moves).filter(([{ piece }]) => moves.before === undefined || !isAround(piece)).flatMap(([gone, come]) => pairsOf(gone, come)));
