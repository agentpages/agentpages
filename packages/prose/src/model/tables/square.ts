import type { Node } from "prosemirror-model";
import { runOf, withAttrs } from "../places.js";
import { freshId, type Random } from "../ids.js";
import { blankCell, filled, type Grid, gridOf, type Slot, tableOf, Taken, upTo } from "./grid.js";
import { textsOf } from "./shape.js";

/** What a table is repaired with: the table before a merge, and a source of new ids. */
export interface Squaring {
  before?: Node | undefined;
  random: Random;
}

/** The cells of one row, by their columns. */
type Row = Map<string, Node>;

const columnOf = (cell: Node): unknown => cell.attrs.column;

/** The cells of a row. Two in one column are one. */
const rowIn = (node: Node): Row => {
  const row: Row = new Map();
  for (const cell of node.children) {
    const column = String(columnOf(cell));
    const had = row.get(column);
    row.set(column, had === undefined ? cell : had.copy(textsOf([{ node: had }, { node: cell }], cell.type.schema)));
  }
  return row;
};

/** Puts a column in the order after the one before it in a row, unless it is there. Returns where the next one goes. */
const ordered = (columns: string[], { column, at }: { column: string; at: number }): number => {
  const found = columns.indexOf(column);
  if (found === -1) columns.splice(at, 0, column);
  return (found === -1 ? at : found) + 1;
};

/** Where each column is, in an order that all rows agree on. */
const orderIn = (rows: readonly Row[]): string[] => {
  const columns: string[] = [];
  for (const row of rows) [...row.keys()].reduce((at, column) => ordered(columns, { column, at }), 0);
  return columns;
};

interface Columned {
  rows: Row[];
  columns: string[];
}

/** How far a cell can reach that wants to be so wide, where each next place is free. */
const reach = (most: number, isFree: (by: number) => boolean): number => runOf(upTo(most), (by) => by === 0 || isFree(by)).length;

/** Where every cell is, none on another: one that would be gets smaller. */
const placed = ({ rows, columns }: Columned): Slot[] => {
  const cells = rows.flatMap((cellsIn, row) =>
    [...cellsIn].map(([column, node]) => ({ node, row, col: columns.indexOf(column), rowspan: 1, colspan: 1 })).toSorted((one, other) => one.col - other.col),
  );
  const taken = new Taken(cells);
  return cells.map(({ node, row, col }) => {
    const colspan = reach(Math.min(Number(node.attrs.colspan), columns.length - col), (by) => !taken.has({ row, col: col + by }));
    const isFree = (by: number): boolean => upTo(colspan).every((right) => !taken.has({ row: row + by, col: col + right }));
    const slot = { node, row, col, rowspan: reach(Math.min(Number(node.attrs.rowspan), rows.length - row), isFree), colspan };
    taken.add(slot);
    return slot;
  });
};

const isSmaller = ({ node, rowspan, colspan }: Slot): boolean => rowspan < Number(node.attrs.rowspan) || colspan < Number(node.attrs.colspan);

/** The rows that were there before, then and now. */
const sharedRows = (table: Node, before: Node): { at: number; was: Row; now: Row }[] => {
  const earlier = new Map(before.children.map((row) => [row.attrs.id, rowIn(row)]));
  return table.children.flatMap((row, at) => {
    const was = earlier.get(row.attrs.id);
    return was === undefined ? [] : [{ at, was, now: rowIn(row) }];
  });
};

/**
 * The columns that someone removed while another one added a row, which still has a cell in them. It shows in the rows
 * that both knew: they have lost that cell, and to no other cell.
 */
const removedIn = (table: Node, { columns, slots, before }: { columns: string[]; slots: Slot[]; before: Node }): string[] => {
  const taken = new Taken(slots);
  const shared = sharedRows(table, before);
  return columns.filter((column, col) => {
    const lacks = shared.filter(({ at, now }) => !now.has(column) && !taken.has({ row: at, col }));
    const isOld = shared.some(({ was }) => was.has(column));
    return isOld ? lacks.some(({ was }) => was.has(column)) : lacks.length > 0 && lacks.length === shared.length;
  });
};

/** A row without some columns. What is written in their cells goes to the ones beside them. */
const without = (row: Row, { columns, removed }: { columns: string[]; removed: string[] }): Row => {
  const kept: Row = new Map([...row].filter(([column]) => !removed.includes(column)));
  for (const column of removed) {
    const node = row.get(column);
    const at = columns.indexOf(column);
    const beside = [...columns.slice(0, at).toReversed(), ...columns.slice(at)].find((other) => !removed.includes(other)) ?? column;
    if (node === undefined) continue;
    const cell = kept.get(beside) ?? blankCell(node.type.schema, { column: beside });
    kept.set(beside, cell.copy(textsOf([{ node: cell }, { node }], node.type.schema)));
  }
  return kept;
};

const withoutRemoved = (table: Node, { rows, columns, before }: Columned & { before: Node }): Columned => {
  const slots = placed({ rows, columns });
  const removed = slots.some(isSmaller) ? [] : removedIn(table, { columns, slots, before });
  if (removed.length === columns.length) return { rows, columns };
  return { rows: rows.map((row) => without(row, { columns, removed })), columns: columns.filter((column) => !removed.includes(column)) };
};

/** The columns that cells without one are in: those of the cells above and below them. */
const columnsIn = ({ slots }: Grid, random: Random): ((slot: Slot) => string) => {
  const known = new Map(slots.filter(({ node }) => columnOf(node) !== null).map(({ col, node }) => [col, String(columnOf(node))]));
  const taken = new Set<string>(known.values());
  return ({ col }) => {
    const column = known.get(col) ?? freshId(taken, random);
    taken.add(column);
    known.set(col, column);
    return column;
  };
};

/** A table with a column for every cell. Nothing else in it changes. */
export const columned = (table: Node, random: Random): Node => {
  const grid = gridOf(table);
  if (grid.slots.every(({ node }) => columnOf(node) !== null)) return table;
  const columnAt = columnsIn(grid, random);
  const slots = grid.slots.map((slot) => (columnOf(slot.node) === null ? { ...slot, node: withAttrs(slot.node, { column: columnAt(slot) }) } : slot));
  return tableOf(table, { ...grid, slots });
};

/** A cell with a place to write in, in its column. */
const completed = (slot: Slot, column: string | undefined): Slot => {
  const node = slot.node.childCount === 0 ? slot.node.copy(textsOf([], slot.node.type.schema)) : slot.node;
  return { ...slot, node: columnOf(node) === column ? node : withAttrs(node, { column }) };
};

/**
 * Repairs a table after a merge: every place of it is in one cell, and every cell is in a column. It has no more than
 * its rows and cells do, so that someone who adds a row and someone who adds or removes a column both get their way.
 * Nothing is left of a table without rows or columns.
 */
export const squared = (table: Node, { before, random }: Squaring): Node | undefined => {
  const known = columned(table, random);
  const rows = known.children.map(rowIn);
  const all = { rows, columns: orderIn(rows) };
  const { rows: kept, columns } = before === undefined ? all : withoutRemoved(known, { ...all, before });
  if (kept.length === 0 || columns.length === 0) return undefined;
  const grid = filled({ schema: known.type.schema, rows: known.children, width: columns.length, slots: placed({ rows: kept, columns }) });
  const now = tableOf(known, { ...grid, slots: grid.slots.map((slot) => completed(slot, columns[slot.col])) });
  return now.eq(table) ? table : now;
};
