import { keySetOf, type Piece } from "../pieces.js";
import { isOfTable, tokensIn } from "../tokens.js";
import { rowsIn } from "./units.js";

const isA = (type: string): ((piece: Piece) => boolean) => ({ node }) => node.type.name === type;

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

const layoutOf = (pieces: readonly Piece[], known: ReadonlySet<string>): string[] => {
  const tables: Piece[][] = [];
  let current: Piece[] | undefined;
  for (const piece of pieces) {
    if (isA("table")(piece)) {
      current = [];
      tables.push(current);
    }
    current?.push(piece);
  }
  return tables
    .map((table) => table.filter(({ node, key }) => isOfTable(node) && known.has(key)))
    .filter((table) => table.length > 0)
    .map((table) => JSON.stringify(table.map(({ key, node: { attrs } }): unknown[] => [key, attrs.rowspan, attrs.colspan])))
    .toSorted();
};

const keepsParts = (pieces: readonly Piece[], known: ReadonlySet<string>): boolean => {
  let need: boolean | null = null;
  for (const { node } of pieces.filter(({ key }) => known.has(key))) {
    if (need !== null && (need ? node.type.name !== "row" : !node.isTextblock)) return false;
    if (node.type.name === "table") need = true;
    else need = node.type.name === "cell" ? false : null;
  }
  return true;
};

/** Whether the tables that stay changed by whole rows that came or went, and by what is written in their cells, and by nothing else. */
export const isByRows = ([was, now]: [readonly Piece[], readonly Piece[]]): boolean => {
  const [before, after] = [keySetOf(was), keySetOf(now)];
  return keepsParts(was, after) && isOnlyRows(was, after) && isOnlyRows(now, before) && JSON.stringify(layoutOf(was, after)) === JSON.stringify(layoutOf(now, before));
};
