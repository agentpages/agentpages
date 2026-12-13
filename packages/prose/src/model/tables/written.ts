import type * as Y from "yjs";
import { trimmed } from "../letters.js";
import type { Piece } from "../pieces.js";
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

/** Whether every table is whole while pieces of a text are at both places, the one they go from and the one they go to. */
export const canMove = (sides: [readonly Piece[], readonly Piece[]]): boolean => !changesTable(sides) || isByRows(sides);

/** Pieces of a text and those that they are to be, and the most bytes that one change is to take. */
export interface TableChange extends PieceChange {
  most: number;
}

/**
 * What makes the table among some blocks another one, or null when none has other parts than it had. A table is whole
 * after each change: what comes or goes by rows is one change for each, and anything else that is too large for one goes
 * column by column where that can be.
 */
export const tableWrites = (text: Y.Text, change: TableChange): TextWrite[] | null => {
  const sides: [readonly Piece[], readonly Piece[]] = [change.was, change.now];
  if (!changesTable(sides)) return null;
  const writes = piecesWrites(text, change);
  if (isByRows(sides)) return writes;
  return (bytesIn(writes) > change.most ? columnWrites(text, change) : null) ?? asWhole(writes);
};
