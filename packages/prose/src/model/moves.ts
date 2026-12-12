import type { Node } from "prosemirror-model";
import { ReplaceStep, type Step } from "prosemirror-transform";
import type * as Y from "yjs";
import { idsAt } from "./again.js";
import { startOf } from "./flat.js";
import { lengthOf, lengthOfAll, type Piece, piecesOf } from "./pieces.js";
import { tokensIn } from "./tokens.js";
import { inserted, removed } from "./writes.js";
import { noting, type TextWrite } from "./writing.js";

/** A piece that a change took out of a text or put into it, and the ids of its places there. */
export interface HeldPiece {
  piece: Piece;
  ids: Y.ID[];
}

/** The whole pieces that a change took out of a text, and those that it put into it. */
export interface Moves {
  gone: HeldPiece[];
  come: HeldPiece[];
}

export const noMoves = (): Moves => ({ gone: [], come: [] });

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

/** Notes pieces that a change is about to take out of a text. */
export const goneNoted = (text: Y.Text, [at, pieces, moves]: [number, readonly Piece[], Moves]): TextWrite =>
  noting(() => { moves.gone = [...moves.gone, ...heldAt(text, [at, pieces])]; });

/** Notes pieces that a change has put into a text. */
export const comeNoted = (text: Y.Text, [at, pieces, moves]: [number, readonly Piece[], Moves]): TextWrite =>
  noting(() => { moves.come = [...moves.come, ...heldAt(text, [at, pieces])]; });

/** What takes pieces out of a text at a place. It notes them. */
export const piecesTaken = (text: Y.Text, [at, pieces, moves]: [number, readonly Piece[], Moves]): TextWrite[] =>
  [goneNoted(text, [at, pieces, moves]), ...removed(text, [at, tokensIn(pieces)])];

/** What puts pieces into a text at a place. It notes them. */
export const piecesPut = (text: Y.Text, [at, pieces, moves]: [number, readonly Piece[], Moves]): TextWrite[] =>
  [...inserted(text, [at, tokensIn(pieces)]), comeNoted(text, [at, pieces, moves])];

/** Whether a step takes whole blocks out, puts them in, or puts others in their place. */
export const isWhole = (step: Step, doc: Node): step is ReplaceStep => {
  if (!(step instanceof ReplaceStep) || step.slice.openStart > 0 || step.slice.openEnd > 0) return false;
  const [from, to] = [doc.resolve(step.from), doc.resolve(step.to)];
  const gone = new Set<unknown>(doc.children.slice(from.index(), to.index()).map(({ attrs }): unknown => attrs.id));
  return from.depth === 0 && to.depth === 0 && !step.slice.content.content.some(({ attrs }) => gone.has(attrs.id));
};

/** What writes a step that takes out or puts in whole blocks of a document. It notes which. */
export const wholeWrites = (text: Y.Text, { step, doc, moves }: { step: ReplaceStep; doc: Node; moves: Moves }): TextWrite[] => {
  const [from, to] = [doc.resolve(step.from).index(), doc.resolve(step.to).index()];
  const start = startOf(doc.children.slice(0, from));
  return [...piecesTaken(text, [start, piecesOf(doc.children.slice(from, to)), moves]), ...piecesPut(text, [start, piecesOf(step.slice.content.content), moves])];
};
