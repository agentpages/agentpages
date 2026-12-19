import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { markerAt, setAttrs } from "./flat.js";
import type { HeldPiece, Moves } from "./held.js";
import { freshId } from "./ids.js";
import { piecesPut, piecesTaken } from "./moves.js";
import { keySetOf, lengthOf, lengthOfAll, type Piece } from "./pieces.js";
import { withAttrs } from "./places.js";
import { BARE, noting, puttingNothing, type TextWrite } from "./writing.js";
import { keptWrites, partsAround, type PieceChange, type PlacedPart } from "./written.js";

/** The places of the pieces that no other one of a list has the name of. Two blocks may have one, and some have none. */
const alone = (pieces: readonly Piece[]): Map<string, number> => {
  const places = [...pieces.entries()];
  const last = new Map(places.map(([at, { key }]) => [key, at]));
  const again = new Set(places.filter(([at, { key }]) => last.get(key) !== at).map(([, { key }]) => key));
  return new Map([...last].filter(([key]) => !again.has(key)));
};

/** What goes, comes and is kept of some pieces: those that stay, and between two of them those that are there before and after. */
export const movedParts = ([was, now]: [readonly Piece[], readonly Piece[]], stay: ReadonlySet<string>): PlacedPart[] => {
  const places = alone(now);
  const stays = [...alone(was)].flatMap(([key, at]): [number, number][] => {
    const place = places.get(key);
    return place === undefined || !stay.has(key) ? [] : [[at, place]];
  });
  return partsAround([was, now], stays);
};

/** Whether something went from its place and is in another one. */
export const isMove = ([was, now]: [readonly Piece[], readonly Piece[]], parts: readonly PlacedPart[]): boolean => {
  const known = keySetOf(was);
  return parts.some((part) => part.added && now.slice(part.now, part.now + part.count).some(({ key }) => known.has(key)));
};

/** A piece that comes into a text. A table that moves has another name until the one that it is a copy of is gone, so that both are whole. */
const renamed = (piece: Piece, before: ReadonlyMap<string, HeldPiece>): Piece =>
  piece.node.type.name === "table" && before.has(piece.key)
    ? { ...piece, node: withAttrs(piece.node, { id: freshId(new Set([piece.node.attrs.id]), Math.random) }) }
    : piece;

/** What finds the marker of a piece that came to a place, and what gives that its own name back later. */
const namedBack = (text: Y.Text, [at, was, now]: [number, Node, Node]): [TextWrite, TextWrite] => {
  const markers: Y.Map<unknown>[] = [];
  return [
    noting(() => { markerAt(text, at).forEach((marker) => { markers.push(marker); }); }),
    { bytes: 2 * BARE, act: puttingNothing(() => { markers.forEach((marker) => { setAttrs(marker, [was, now]); }); }) },
  ];
};

/** What puts pieces into a text at a place, and what gives the tables among them their names back. */
const comeWrites = (text: Y.Text, { at, comes, moves, before }: { at: number; comes: readonly Piece[]; moves: Moves; before: ReadonlyMap<string, HeldPiece> }): { puts: TextWrite[]; names: TextWrite[] } => {
  let place = at;
  const pieces: Piece[] = [];
  const named: [TextWrite, TextWrite][] = [];
  for (const piece of comes) {
    const put = renamed(piece, before);
    pieces.push(put);
    if (put !== piece) named.push(namedBack(text, [place, put.node, piece.node]));
    place += lengthOf(put);
  }
  return { puts: [...piecesPut(text, [at, pieces, moves]), ...named.map(([found]) => found)], names: named.map(([, back]) => back) };
};

/** Pieces of a text and those that they are to be, and what goes, comes and is kept of them. */
export interface PiecesMoved extends PieceChange {
  before: ReadonlyMap<string, HeldPiece>;
  parts: readonly PlacedPart[];
}

/**
 * What moves pieces of a text. All that comes is there before anything goes, so that no letter is ever in neither place:
 * not between two changes, and not while an undo takes them back from the last to the first.
 */
export const movedWrites = (text: Y.Text, { at: start, was, now, moves, before, parts }: PiecesMoved): TextWrite[] => {
  const [come, gone, names]: [TextWrite[][], TextWrite[][], TextWrite[][]] = [[], [], []];
  let at = start;
  for (const part of parts) {
    const [beforePart, after] = [was.slice(part.was, part.was + part.count), now.slice(part.now, part.now + part.count)];
    if (part.removed) gone.unshift(piecesTaken(text, [at, beforePart, moves]));
    else if (part.added) {
      const { puts, names: back } = comeWrites(text, { at, comes: after, moves, before });
      come.push(puts);
      names.push(back);
    } else come.push(keptWrites(text, { at, was: beforePart, now: after, moves }));
    at += lengthOfAll(part.removed ? beforePart : after);
  }
  return [...come, ...gone, ...names].flat();
};
