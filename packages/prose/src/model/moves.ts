import type * as Y from "yjs";
import { idsAt, type Rewritten } from "./again.js";
import { byKey } from "./ranges.js";
import { lengthOf, lengthOfAll, type Piece } from "./pieces.js";

/** A piece that a change took out of a text or put into it, and the ids of its places there. */
export interface HeldPiece {
  piece: Piece;
  ids: Y.ID[];
}

/** The whole pieces that a change took out of a text, those that it put into it, and the chips that it changed. */
export interface Moves {
  gone: HeldPiece[];
  come: HeldPiece[];
  remade: Rewritten[];
}

export const noMoves = (): Moves => ({ gone: [], come: [], remade: [] });

/** The moves of one change after those of another. */
export const andThen = (moves: Moves, { gone, come, remade }: Moves): Moves => ({
  gone: [...moves.gone, ...gone],
  come: [...moves.come, ...come],
  remade: [...moves.remade, ...remade],
});

/** Pieces that begin at a place of a text, with their ids there. */
export const heldAt = (text: Y.Text, [start, pieces]: [number, readonly Piece[]]): HeldPiece[] => {
  const ids = idsAt(text, [start, lengthOfAll(pieces)]);
  let at = 0;
  return pieces.map((piece) => {
    const from = at;
    at += lengthOf(piece);
    return { piece, ids: ids.slice(from, at) };
  });
};

/** What was taken out, each with what was put in as the same piece, first to last. Two blocks may have one id until the Store gives one of them another. */
export const pairedIn = ({ gone, come }: Pick<Moves, "gone" | "come">): [HeldPiece, HeldPiece][] => {
  const left = byKey(gone, ({ piece }) => piece.key);
  return come.flatMap((now): [HeldPiece, HeldPiece][] => {
    const was = left.get(now.piece.key)?.shift();
    return was === undefined ? [] : [[was, now]];
  });
};
