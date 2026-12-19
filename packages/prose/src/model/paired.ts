import { isSince, itemOf, keyOf, type Rewritten, yjsOf } from "./again.js";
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

/** The marker that a piece ends with, or is. It stays when letters of the piece change, or its name. */
const markerOf = ({ ids }: HeldPiece): string => ids.slice(-1).map(keyOf).join("");

/** A piece and its name. */
const markOf = (held: HeldPiece): string => `${held.piece.key} ${markerOf(held)}`;

/** What is left of some pieces without as many of each as others have, the last of it. */
const without = (some: readonly HeldPiece[], others: readonly HeldPiece[]): HeldPiece[] => {
  const taken = byKey(others, markOf);
  return some.filter((held) => taken.get(markOf(held))?.shift() === undefined);
};

/**
 * What the text held before a change and not after it, each with what it holds as the same piece since, first to last. A
 * step takes out and puts in again what it leaves as it is, and a piece can stand twice between two steps: what goes
 * once more than it comes is gone. Two blocks may have one id until the Store, or the same change, gives one another.
 */
const pairedIn = ({ gone, come, since }: Moves): [HeldPiece, HeldPiece][] => {
  const [left, names] = [byKey(without(gone.toReversed(), come).toReversed(), ({ piece }) => piece.key), byKey(come, markerOf)];
  return without(come, gone).filter(({ ids }) => ids.slice(-1).some(isSince(since))).flatMap((now): [HeldPiece, HeldPiece][] => {
    const named = names.get(markerOf(now))?.find(({ piece }) => left.get(piece.key)?.[0] !== undefined);
    const was = named && left.get(named.piece.key)?.shift();
    return was === undefined ? [] : [[was, now]];
  });
};

/** The letters, atoms and markers that a change took out and put in again, which is all Yjs knows of a move or of another day for a date. Those that stay are no copies. */
export const movedIn = (text: Y.Text, moves: Moves): Rewritten[] =>
  moves.remade
    .concat(pairedIn(moves).filter(([{ piece }]) => moves.before === undefined || !isAround(piece)).flatMap(([gone, come]) => pairsOf(gone, come)))
    .filter(({ now, was }) => isSince(moves.since)(now) && itemOf(yjsOf(text), was)?.deleted === true);
