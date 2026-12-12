import { diffArrays } from "diff";
import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import type { Rewritten } from "./again.js";
import { attributesOf, hasMarker, markerAt, setAttrs } from "./flat.js";
import { hunksBetween } from "./hunks.js";
import { heldAt, type HeldPiece, type Moves } from "./moves.js";
import { insertPieces, lengthOf, lengthOfAll, type Piece } from "./pieces.js";
import { isAtom } from "./places.js";
import { wordsPut } from "./remade.js";

/** The first of the letters that Unicode gives no meaning. */
const PRIVATE_LETTERS = 0xe0_00;

/** What an atom is: two that say the same are one to a comparison. */
const atomKey = ({ type, attrs }: Node): string => JSON.stringify([type.name, attrs]);

/** Reads blocks as text in which every atom is a letter of its own, which none of them has. */
const readerOf = (blocks: readonly Node[]): ((block: Node) => string) => {
  const words = blocks.map(({ textContent }) => textContent).join("");
  const letters = new Map<string, string>();
  let code = PRIVATE_LETTERS;
  for (const atom of new Set(blocks.flatMap(({ children }) => children.filter(isAtom).map(atomKey)))) {
    while (words.includes(String.fromCodePoint(code))) code += 1;
    letters.set(atom, String.fromCodePoint(code));
    code += 1;
  }
  return ({ children }) => children.map((each) => letters.get(atomKey(each)) ?? each.textContent).join("");
};

/** Makes the letters and atoms of a block that begin at a place of the text others. What both have stays the same to Yjs, one by one. Returns the chips that it changed. */
const rewordedIn = (text: Y.Text, [start, was, now]: [number, Node, Node]): Rewritten[] => {
  const read = readerOf([was, now]);
  let shift = 0;
  return hunksBetween(read(was), read(now)).flatMap(({ at, gone, come }) => {
    const from = at + shift;
    shift += come.length - gone.length;
    return wordsPut(text, [start + from, was.content.cut(at, at + gone.length), now.content.cut(from, from + come.length)]);
  });
};

const styledIn = (text: Y.Text, [at, now]: [number, Node]): void => {
  now.forEach((letters, offset) => {
    text.format(at + offset, letters.nodeSize, attributesOf(letters.marks));
  });
};

/** Makes a piece that begins at a place of the text another one, and returns the chips that it changed. */
const pieceWritten = (text: Y.Text, [at, { node: was }, { node: now }]: [number, Piece, Piece]): Rewritten[] => {
  if (was.eq(now)) return [];
  const remade = now.isTextblock ? rewordedIn(text, [at, was, now]) : [];
  if (now.isTextblock) styledIn(text, [at, now]);
  if (hasMarker(now) && !now.hasMarkup(now.type, was.attrs)) setAttrs(markerAt(text, at + now.content.size), [was, now]);
  return remade;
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

/** Makes pieces that stay, and begin at a place of the text, the ones they are now, and returns the chips that it changed. */
const allKept = (text: Y.Text, [start, was, now]: [number, readonly Piece[], readonly Piece[]]): Rewritten[] => {
  let at = start;
  return now.flatMap((piece, offset) => {
    const remade = pieceWritten(text, [at, was[offset] ?? piece, piece]);
    at += lengthOf(piece);
    return remade;
  });
};

/** Takes pieces out of the text at a place, and returns them. */
const takenOut = (text: Y.Text, [at, pieces]: [number, readonly Piece[]]): HeldPiece[] => {
  const held = heldAt(text, [at, pieces]);
  text.delete(at, lengthOfAll(pieces));
  return held;
};

/** Puts pieces into the text at a place, and returns them. */
const putIn = (text: Y.Text, [at, pieces]: [number, readonly Piece[]]): HeldPiece[] => {
  insertPieces(text, [at, pieces]);
  return heldAt(text, [at, pieces]);
};

const isAmong = (others: readonly HeldPiece[]): ((held: HeldPiece) => boolean) => {
  const keys = new Set(others.map(({ piece }) => piece.key));
  return ({ piece }) => keys.has(piece.key);
};

/** The moves among what came and went: the pieces that both lists have. */
const movesAmong = ({ gone, come }: { gone: HeldPiece[][]; come: HeldPiece[][] }): Pick<Moves, "gone" | "come"> => {
  const [left, put] = [gone.flat(), come.flat()];
  return { gone: left.filter(isAmong(put)), come: put.filter(isAmong(left)) };
};

/**
 * Makes the pieces that begin at a place of the text others, so that whatever is the same stays what it is to Yjs.
 * Returns those that it took out of one place and put in another, and the chips that it changed.
 */
export const piecesWritten = (text: Y.Text, [start, was, now]: [number, readonly Piece[], readonly Piece[]]): Moves => {
  const moved: { gone: HeldPiece[][]; come: HeldPiece[][]; remade: Rewritten[][] } = { gone: [], come: [], remade: [] };
  let at = start;
  for (const part of partsBetween(was, now)) {
    const [before, after] = [was.slice(part.was, part.was + part.count), now.slice(part.now, part.now + part.count)];
    if (part.removed === true) moved.gone.push(takenOut(text, [at, before]));
    else if (part.added === true) moved.come.push(putIn(text, [at, after]));
    else moved.remade.push(allKept(text, [at, before, after]));
    at += part.removed === true ? 0 : lengthOfAll(after);
  }
  return { ...movesAmong(moved), remade: moved.remade.flat() };
};
