import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { hasMarker, nameOf, sizeOf } from "./flat.js";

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
const keyed = <T>(items: readonly T[], namedOf: (item: T) => Named): { item: T; key: string }[] => {
  let table: unknown = null;
  let row: unknown = null;
  return items.map((item) => {
    const { type, name } = namedOf(item);
    if (type === "cell") return { item, key: cellKey(row, name) };
    if (type === "row") {
      row = name;
      return { item, key: rowKey(name) };
    }
    const of = type === "end" ? table : name;
    if (type === "table") table = name;
    if (type === "end") table = null;
    return { item, key: `${type} ${String(of)}` };
  });
};

/** What each of some runs with a marker is found by, as the pieces they are. */
export const keysIn = <T extends { marker: Y.Map<unknown> }>(runs: readonly T[]): { item: T; key: string }[] =>
  keyed(runs, ({ marker }) => ({ type: String(marker.get("type")), name: marker.get("column") ?? marker.get("id") }));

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
  return keyed(parts, (node) => ({ type: node.type.name, name: nameOf(node) })).map(({ item: node, key }) => ({ node, key }));
};

/** How many places of the text a piece takes. */
export const lengthOf = ({ node }: Piece): number => (node.isTextblock ? sizeOf(node) : Number(hasMarker(node)));

/** How many places of the text some pieces take. */
export const lengthOfAll = (pieces: readonly Piece[]): number => pieces.reduce((sum, piece) => sum + lengthOf(piece), 0);

/** What all of some pieces are found by. */
export const keySetOf = (pieces: readonly Piece[]): Set<string> => new Set(pieces.map(({ key }) => key));
