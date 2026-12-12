import type { Node } from "prosemirror-model";
import { ReplaceStep, type Step } from "prosemirror-transform";
import type * as Y from "yjs";
import { idsAt, type Rewritten } from "./again.js";
import { startOf } from "./flat.js";
import { lengthOf, lengthOfAll, type Piece, piecesOf } from "./pieces.js";
import { tokensIn } from "./tokens.js";
import { inserted } from "./writes.js";
import { deleted, type TextWrite } from "./writing.js";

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

/** Pieces that begin at a place of a text, with their ids there. */
const heldAt = (text: Y.Text, [start, pieces]: [number, readonly Piece[]]): HeldPiece[] => {
  const ids = idsAt(text, [start, lengthOfAll(pieces)]);
  let at = 0;
  return pieces.map((piece) => {
    const from = at;
    at += lengthOf(piece);
    return { piece, ids: ids.slice(from, at) };
  });
};

/** What takes pieces out of a text at a place. It notes them. */
export const piecesTaken = function* (text: Y.Text, [at, pieces, moves]: [number, readonly Piece[], Moves]): Generator<TextWrite> {
  moves.gone = [...moves.gone, ...heldAt(text, [at, pieces])];
  yield* deleted(text, [at, lengthOfAll(pieces)]);
};

/** What puts pieces into a text at a place. It notes them. */
export const piecesPut = function* (text: Y.Text, [at, pieces, moves]: [number, readonly Piece[], Moves]): Generator<TextWrite> {
  yield* inserted(text, [at, tokensIn(pieces)]);
  moves.come = [...moves.come, ...heldAt(text, [at, pieces])];
};

/** Whether a step takes whole blocks out, puts them in, or puts others in their place. */
export const isWhole = (step: Step, doc: Node): step is ReplaceStep => {
  if (!(step instanceof ReplaceStep) || step.slice.openStart > 0 || step.slice.openEnd > 0) return false;
  const [from, to] = [doc.resolve(step.from), doc.resolve(step.to)];
  const gone = new Set<unknown>(doc.children.slice(from.index(), to.index()).map(({ attrs }): unknown => attrs.id));
  return from.depth === 0 && to.depth === 0 && !step.slice.content.content.some(({ attrs }) => gone.has(attrs.id));
};

/** What writes a step that takes out or puts in whole blocks of a document. It notes which. */
export const wholeWrites = function* (text: Y.Text, { step, doc, moves }: { step: ReplaceStep; doc: Node; moves: Moves }): Generator<TextWrite> {
  const [from, to] = [doc.resolve(step.from).index(), doc.resolve(step.to).index()];
  const start = startOf(doc.children.slice(0, from));
  yield* piecesTaken(text, [start, piecesOf(doc.children.slice(from, to)), moves]);
  yield* piecesPut(text, [start, piecesOf(step.slice.content.content), moves]);
};
