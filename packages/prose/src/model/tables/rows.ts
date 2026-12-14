import { keySetOf, type Piece } from "../pieces.js";
import { tokensIn } from "../tokens.js";
import { rowsIn } from "./units.js";

const isA = (type: string): ((piece: Piece) => boolean) => ({ node }) => node.type.name === type;

/** The rows of some pieces, each with what is in it. */
const rowsOf = (pieces: readonly Piece[]): { key: string; pieces: Piece[] }[] => {
  const rows: { key: string; pieces: Piece[] }[] = [];
  let current: Piece[] | undefined;
  for (const piece of pieces) {
    if (isA("row")(piece)) {
      current = [];
      rows.push({ key: piece.key, pieces: current });
    } else if (isA("end")(piece)) current = undefined;
    current?.push(piece);
  }
  return rows;
};

/** Whether what is only on one side is whole rows, tables and blocks, none of them tied to what stays by a merged cell or a text that moved. */
const isOnlyRows = (pieces: readonly Piece[], known: ReadonlySet<string>): boolean => {
  const isKept = ({ key }: { key: string }): boolean => known.has(key);
  const rows = rowsOf(pieces);
  let at = 0;
  const isUntied = rowsIn(rows.flatMap(({ pieces: row }) => tokensIn(row))).every((tied) => {
    const count = tied.filter((token) => "node" in token && token.node.type.name === "row").length;
    const group = rows.slice(at, at + count);
    at += count;
    return new Set(group.map(isKept)).size === 1;
  });
  return isUntied && rows.every((row) => (isKept(row) ? row.pieces.filter(isA("cell")).every(({ key }) => known.has(key)) : !row.pieces.some(({ key }) => known.has(key))));
};

/** How each table that stays is laid out, wherever it is: which of its rows stay, and the cells of those. */
const layoutOf = (pieces: readonly Piece[], known: ReadonlySet<string>): string[] => {
  let current: unknown[] = [];
  const tables: unknown[][] = [current];
  for (const piece of pieces.filter(({ node, key }) => !node.isTextblock && known.has(key))) {
    if (isA("table")(piece)) {
      current = [];
      tables.push(current);
    }
    current.push([piece.key, piece.node.attrs.rowspan, piece.node.attrs.colspan]);
    if (isA("end")(piece)) {
      current = [];
      tables.push(current);
    }
  }
  return tables.map((table) => JSON.stringify(table)).toSorted();
};

/** Whether every table that stays keeps a row, and every cell that stays a block. */
const keepsParts = (pieces: readonly Piece[], known: ReadonlySet<string>): boolean => {
  const kept = pieces.filter(({ key }) => known.has(key));
  return kept.every((piece, at) => {
    const next = kept.slice(at + 1, at + 2);
    if (isA("table")(piece)) return next.some(isA("row"));
    return !isA("cell")(piece) || next.some(({ node }) => node.isBlock && !["cell", "row", "end"].includes(node.type.name));
  });
};

/** Whether the tables that stay changed by whole rows that came or went, and by what is written in their cells, and by nothing else. */
export const isByRows = ([was, now]: [readonly Piece[], readonly Piece[]]): boolean => {
  const [before, after] = [keySetOf(was), keySetOf(now)];
  return keepsParts(was, after) && isOnlyRows(was, after) && isOnlyRows(now, before) && JSON.stringify(layoutOf(was, after)) === JSON.stringify(layoutOf(now, before));
};
