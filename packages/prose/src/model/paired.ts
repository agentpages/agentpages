import { keyOf, type Rewritten } from "./again.js";
import { trimmed } from "./letters.js";
import type { HeldPiece, Moves } from "./moves.js";
import { byKey } from "./ranges.js";
import { isSame, sizeIn, type Token, tokensIn } from "./tokens.js";

/** The places of a piece that are in its copy: those at its start and at its end that read the same. */
const pairsOf = (was: HeldPiece, now: HeldPiece): Rewritten[] => {
  const tokens: [Token[], Token[]] = [tokensIn([was.piece]), tokensIn([now.piece])];
  const differs = trimmed(tokens, isSame)({ was: 0, gone: tokens[0].length, now: 0, come: tokens[1].length });
  const [start, end] = [sizeIn(tokens[0].slice(0, differs.was)), sizeIn(tokens[0].slice(differs.was + differs.gone))];
  const shift = now.ids.length - was.ids.length;
  return was.ids.flatMap((id, at): Rewritten[] => {
    const copy = now.ids[at < start ? at : at + shift];
    return copy !== undefined && (at < start || at >= was.ids.length - end) ? [{ now: copy, was: id }] : [];
  });
};

/** The marker that a piece ends with, or is. It stays when letters of the piece change. */
const markOf = ({ ids }: HeldPiece): string => ids.slice(-1).map(keyOf).join("");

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
export const movedIn = (moves: Moves): Rewritten[] => [...moves.remade, ...pairedIn(moves).flatMap(([gone, come]) => pairsOf(gone, come))];
