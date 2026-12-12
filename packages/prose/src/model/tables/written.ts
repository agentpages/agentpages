import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { trimmed } from "../letters.js";
import { type Piece, piecesOf } from "../pieces.js";
import { isOfTable } from "../tokens.js";
import { asWhole, bytesIn, type TextWrite } from "../writing.js";
import { type PieceChange, piecesWrites } from "../written.js";
import { columnWrites } from "./columns.js";
import { isByRows } from "./rows.js";

const isSamePiece = (one: Piece | undefined, other: Piece | undefined): boolean =>
  one !== undefined && other !== undefined && one.key === other.key && one.node.eq(other.node);

/** The pieces of two lists that differ, from the first to the last. */
const differing = (was: readonly Piece[], now: readonly Piece[]): Piece[] => {
  const { was: start, gone, come } = trimmed([was, now], isSamePiece)({ was: 0, gone: was.length, now: 0, come: now.length });
  return [...was.slice(start, start + gone), ...now.slice(start, start + come)];
};

/** Whether a table that stays has other rows or cells than it had, or changed in more than one of them. */
const changesTable = ([was, now]: [readonly Piece[], readonly Piece[]]): boolean => {
  const tables = new Set(now.filter(({ node }) => node.type.name === "table").map(({ key }) => key));
  return was.some(({ key }) => tables.has(key)) && differing(was, now).some(({ node }) => isOfTable(node));
};

/** Blocks that begin at a place of a text, and those that they are to be, and the most bytes that one change is to take. */
interface TableChange extends Pick<PieceChange, "at" | "moves"> {
  blocks: [was: readonly Node[], now: readonly Node[]];
  most: number;
}

/**
 * What makes the table among some blocks another one, or null when none has other parts than it had. A table is whole
 * after each change: what comes or goes by rows is one change for each, and anything else that is too large for one goes
 * column by column where that can be.
 */
export const tableWrites = (text: Y.Text, { at, blocks: [before, after], moves, most }: TableChange): TextWrite[] | null => {
  const change = { at, was: piecesOf(before), now: piecesOf(after), moves };
  const sides: [Piece[], Piece[]] = [change.was, change.now];
  if (!changesTable(sides)) return null;
  const writes = piecesWrites(text, change);
  if (isByRows(sides)) return writes;
  return (bytesIn(writes) > most ? columnWrites(text, change) : null) ?? asWhole(writes);
};

/** What makes some blocks others, by their names. */
export const blocksWrites = (text: Y.Text, change: TableChange): TextWrite[] => {
  const { at, blocks: [was, now], moves } = change;
  return tableWrites(text, change) ?? piecesWrites(text, { at, was: piecesOf(was), now: piecesOf(now), moves });
};
