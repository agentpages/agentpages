import { type Attrs, Fragment, type Node, type Schema } from "prosemirror-model";
import { most } from "../numbers.js";
import { type Block, blocksIn, isBlank, isTable, withAttrs } from "../places.js";

/** A row and a column, from 0. */
export interface GridPlace {
  row: number;
  col: number;
}

/** A cell, the first row and column it is in, and how many it is in. */
export interface Slot extends GridPlace {
  node: Node;
  rowspan: number;
  colspan: number;
  /** How far into its table it is. A new one is nowhere yet. */
  at?: number;
}

/** A table as it is laid out. */
export interface Grid {
  /** The schema of the table, which new cells are of. */
  schema: Schema;
  rows: readonly Node[];
  width: number;
  slots: readonly Slot[];
}

/** How many cells a table can have. */
export const MOST_CELLS = 10_000;

/** A place as the key of a map. */
export const keyOf = ({ row, col }: GridPlace): string => `${String(row)},${String(col)}`;

export const upTo = (count: number): number[] => Array.from({ length: count }, (_, at) => at);

/** Every place that a cell takes. */
export const placesOf = ({ row, col, rowspan, colspan }: Omit<Slot, "node">): GridPlace[] =>
  upTo(rowspan).flatMap((down) => upTo(colspan).map((right) => ({ row: row + down, col: col + right })));

export const covers = (slot: Omit<Slot, "node">, { row, col }: GridPlace): boolean =>
  row >= slot.row && row < slot.row + slot.rowspan && col >= slot.col && col < slot.col + slot.colspan;

/** The places that some cells take. */
export class Taken {
  readonly #keys: Set<string>;

  constructor(slots: readonly Omit<Slot, "node">[]) {
    this.#keys = new Set(slots.flatMap(placesOf).map(keyOf));
  }

  add(slot: Omit<Slot, "node">): void {
    for (const place of placesOf(slot)) this.#keys.add(keyOf(place));
  }

  has(place: GridPlace): boolean {
    return this.#keys.has(keyOf(place));
  }

  /** The first free column of a row, from one on. */
  next({ row, col }: GridPlace): number {
    return this.has({ row, col }) ? this.next({ row, col: col + 1 }) : col;
  }
}

/** Lays out a table as a browser does. */
export const gridOf = (table: Node): Grid => {
  const taken = new Taken([]);
  const slots: Slot[] = [];
  table.forEach((rowNode, ...[start, row]) => {
    rowNode.forEach((node, inner) => {
      const { colspan, rowspan } = node.attrs;
      const col = taken.next({ row, col: 0 });
      const slot = { node, row, col, rowspan: Math.min(Number(rowspan), table.childCount - row), colspan: Number(colspan), at: start + 1 + inner };
      taken.add(slot);
      slots.push(slot);
    });
  });
  return { schema: table.type.schema, rows: table.children, width: most([0, ...slots.map(({ col, colspan }) => col + colspan)]), slots };
};

export const slotAt = ({ slots }: Grid, place: GridPlace): Slot | undefined => slots.find((slot) => covers(slot, place));

export const blankCell = (schema: Schema, attrs: Attrs = {}): Node => schema.node("cell", attrs, schema.node("textblock"));

export const isBlankCell = (cell: Node): boolean => cell.children.every(isBlank);

/** What a new cell has of the others in its column. */
const likenessIn = ({ slots }: Grid): ((col: number) => Attrs) => {
  const byCol = new Map(slots.filter(({ colspan }) => colspan === 1).toReversed().map(({ col, node }) => [col, node.attrs]));
  return (col) => {
    const attrs: Attrs = byCol.get(col) ?? {};
    return Object.fromEntries(["column", "align", "width"].map((name): [string, unknown] => [name, attrs[name] ?? null]));
  };
};

/** A grid with an empty cell wherever none is. */
export const filled = (grid: Grid): Grid => {
  const taken = new Taken(grid.slots);
  const likeness = likenessIn(grid);
  const free = grid.rows.flatMap((_, row) => upTo(grid.width).map((col) => ({ row, col }))).filter((place) => !taken.has(place));
  return { ...grid, slots: [...grid.slots, ...free.map((place) => Object.assign(place, { node: blankCell(grid.schema, likeness(place.col)), rowspan: 1, colspan: 1 }))] };
};

const spanned = ({ node, rowspan, colspan }: Slot): Node =>
  node.attrs.rowspan === rowspan && node.attrs.colspan === colspan ? node : withAttrs(node, { rowspan, colspan });

/** The rows of a grid, with their cells. */
export const rowsOf = ({ rows, slots }: Grid): Node[] => {
  const byRow = rows.map((): Slot[] => []);
  for (const slot of slots) byRow[slot.row]?.push(slot);
  return rows.map((row, at) => row.copy(Fragment.from(byRow[at]?.toSorted((one, other) => one.col - other.col).map(spanned))));
};

/** A table laid out as a grid is. */
export const tableOf = (table: Node, grid: Grid): Node => table.copy(Fragment.from(rowsOf(grid)));

/** The texts of a cell. */
export const textsIn = (table: Block, { node, row, col, at = 0 }: Slot): Block[] =>
  blocksIn(node, table.pos + at + 2).map((block) => Object.assign(block, { cell: { table, row, col } }));

/** Blocks, with the texts of a table in place of it. */
export const textsAmong = (blocks: readonly Block[]): Block[] =>
  blocks.flatMap((block) => (isTable(block.node) ? gridOf(block.node).slots.flatMap((slot) => textsIn(block, slot)) : [block]));

/** The blocks that some texts are in or are, each once. */
export const outermost = (blocks: readonly Block[]): Block[] => {
  const all = new Map(blocks.map((block) => block.cell?.table ?? block).map((block) => [block.pos, block]));
  return [...all.values()];
};
