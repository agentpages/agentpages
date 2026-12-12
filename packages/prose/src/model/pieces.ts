import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { entriesOf, hasMarker, insertWords, nameOf, type Run, sizeOf, typeIn } from "./flat.js";

/**
 * What one marker of a text is of: a block with its letters, or a table, a row, a cell or the end of a table, without
 * what is in it. The blocks of a document are pieces in the order of the text. What is the same has the same key.
 */
export interface Piece {
  node: Node;
  key: string;
}

/** What a marker is of, and its name. */
interface Named {
  type: string;
  name: unknown;
}

/** What a row is found by. */
export const rowKey = (id: unknown): string => `row ${String(id)}`;

/** What a cell is found by: its column in its row. */
export const cellKey = (row: unknown, column: unknown): string => `cell ${String(row)} ${String(column)}`;

/** What each of some pieces is found by. The end of a table is found by the table, and one of no table by nothing. */
const keysOf = (pieces: readonly Named[]): string[] => {
  let [table, row]: unknown[] = [null, null];
  return pieces.map(({ type, name }) => {
    if (type === "cell") return cellKey(row, name);
    if (type === "row") {
      row = name;
      return rowKey(name);
    }
    const of = type === "end" ? table : name;
    if (type === "table") table = name;
    if (type === "end") table = null;
    return `${type} ${String(of)}`;
  });
};

/** What each of some runs is found by, as the pieces they are. */
export const keysIn = (runs: readonly Run[]): string[] =>
  keysOf(runs.map((run) => ({ type: typeIn(run), name: run.marker?.get("column") ?? run.marker?.get("id") })));

const isTable = ({ type }: Node): boolean => type.name === "table";

const bare = (node: Node): Node => node.type.create(node.attrs);

/** A table, its rows, its cells and the blocks in those, each alone, and the end of it. */
const partsOf = (table: Node): Node[] => [
  bare(table),
  ...table.children.flatMap((row) => [bare(row), ...row.children.flatMap((cell) => [bare(cell), ...cell.children])]),
  table.type.schema.node("end"),
];

/** The pieces that some blocks, rows or cells are. */
export const piecesOf = (nodes: readonly Node[]): Piece[] => {
  const parts = nodes.flatMap((node) => (isTable(node) ? partsOf(node) : [node]));
  const keys = keysOf(parts.map((node) => ({ type: node.type.name, name: nameOf(node) })));
  return parts.map((node, at) => ({ node, key: keys[at] ?? "" }));
};

/** How many places of the text a piece takes. */
export const lengthOf = ({ node }: Piece): number => (node.isTextblock ? sizeOf(node) : Number(hasMarker(node)));

/** How many places of the text some pieces take. */
export const lengthOfAll = (pieces: readonly Piece[]): number => pieces.reduce((sum, piece) => sum + lengthOf(piece), 0);

/** Writes a piece into a text at a place, its letters and its marker. */
const insertPiece = (text: Y.Text, [at, { node }]: [number, Piece]): void => {
  const place = node.isTextblock ? node.children.reduce((before, words) => insertWords(text, [before, words]), at) : at;
  if (hasMarker(node)) text.insertEmbed(place, new Y.Map(entriesOf(node)));
};

/** Writes pieces into a text at a place. */
export const insertPieces = (text: Y.Text, [at, pieces]: [number, readonly Piece[]]): void => {
  pieces.reduce((place, piece) => {
    insertPiece(text, [place, piece]);
    return place + lengthOf(piece);
  }, at);
};

/** Writes blocks into a text at a place. */
export const insertBlocks = (text: Y.Text, [at, nodes]: [number, readonly Node[]]): void => {
  insertPieces(text, [at, piecesOf(nodes)]);
};
