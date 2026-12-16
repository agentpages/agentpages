import type * as Y from "yjs";
import { idsAt, type Rewritten } from "./again.js";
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
  /** What goes and may come back, before any of it went, when the change is written as several: each then says which letters it writes again. */
  before?: ReadonlyMap<string, HeldPiece>;
}

export const noMoves = (): Moves => ({ gone: [], come: [], remade: [] });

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
