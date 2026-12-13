import type { Node } from "prosemirror-model";
import { keySetOf, lengthOf, lengthOfAll, type Piece } from "../pieces.js";
import { byKey } from "../ranges.js";

/** A cell of a column that comes or goes, with its blocks, and where it is in the text when the whole column is there. */
export interface Cell {
  pieces: Piece[];
  node: Node;
  at: number;
  row: number;
  /** The cell of the column in the row above. */
  above: Cell | undefined;
  /** How many rows further down the column goes on. */
  below: number;
}

const typeOf = ({ node }: Piece): string => node.type.name;

const isSame = (one: readonly Piece[], other: readonly Piece[]): boolean =>
  one.length === other.length && one.every(({ key, node }, at) => other.slice(at, at + 1).some((piece) => key === piece.key && node.eq(piece.node)));

/** Whether a piece is a cell in one place, or a block of the cell before it. */
const isOfCell = ({ node }: Piece, isInside: boolean): boolean => (node.type.name === "cell" ? node.attrs.rowspan === 1 && node.attrs.colspan === 1 : isInside);

/** Whether some pieces are others and whole cells beside them. */
export const hasOnlyCells = (pieces: readonly Piece[], others: readonly Piece[]): boolean => {
  const known = keySetOf(others);
  return isSame(pieces.filter(({ key }) => known.has(key)), others) && pieces.every((piece, at) => {
    const prev = pieces[at - 1];
    return known.has(piece.key) || isOfCell(piece, prev !== undefined && !known.has(prev.key));
  });
};

/** Notes of each cell of a column which one is above it, and how many are below. */
const linked = (cells: Cell[]): Cell[] => {
  const last = new Map<unknown, Cell>();
  for (const cell of cells) {
    const column: unknown = cell.node.attrs.column;
    const before = last.get(column);
    if (before?.row === cell.row - 1) cell.above = before;
    last.set(column, cell);
  }
  for (const { above, below } of cells.toReversed()) if (above !== undefined) above.below = below + 1;
  return cells;
};

/** The cells among some pieces that the others have not, in the order of the text. */
export const cellsIn = (pieces: readonly Piece[], others: readonly Piece[]): Cell[] => {
  const known = keySetOf(others);
  const cells: Cell[] = [];
  let [at, row] = [0, 0];
  for (const piece of pieces) {
    if (typeOf(piece) === "row") row += 1;
    if (!known.has(piece.key) && typeOf(piece) === "cell") cells.push({ pieces: [], node: piece.node, at, row, above: undefined, below: 0 });
    if (!known.has(piece.key)) cells.slice(-1).forEach((cell) => { cell.pieces.push(piece); });
    at += lengthOf(piece);
  }
  return linked(cells);
};

const sizeOf = ({ pieces }: Cell): number => lengthOfAll(pieces);

/** The cells of the columns that begin them, each where it is while no other is there, and then those of each other row. */
export const stagesOf = (cells: readonly Cell[]): Cell[][] => {
  let later = 0;
  const firsts = cells.flatMap((cell) => {
    if (cell.above === undefined) return [{ ...cell, at: cell.at - later }];
    later += sizeOf(cell);
    return [];
  });
  return [firsts, ...byKey(cells.filter(({ above }) => above !== undefined), ({ row }) => row).values()];
};
