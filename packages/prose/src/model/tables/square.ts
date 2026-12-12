import { Fragment, type Node } from "prosemirror-model";
import { LOOSE, nameOf } from "../flat.js";
import { freshId, type Random } from "../ids.js";
import { cellKey, rowKey } from "../pieces.js";
import { isBlank, runOf, withAttrs } from "../places.js";
import { filled, type Grid, gridOf, type Slot, tableOf, Taken, upTo } from "./grid.js";

/** What a table is made whole with: the rows and cells that a merge brought, by what they are found by, and a source of new ids. */
export interface Squaring {
  brought: ReadonlySet<string>;
  random: Random;
}

/** A row as it was found, and its cells by their columns. */
interface Row {
  node: Node;
  cells: Map<string, Node>;
}

const columnOf = (cell: Node): string => String(cell.attrs.column);

/** What is written in a cell or a row. An empty paragraph is nothing. */
const wordsIn = (nodes: readonly Node[]): Node[] => nodes.flatMap((node) => (node.isTextblock ? [node] : wordsIn(node.children))).filter((node) => !isBlank(node));

/** A cell with what was written in others before and after it. */
const holding = (cell: Node, { before, after }: { before: readonly Node[]; after: readonly Node[] }): Node =>
  before.length + after.length === 0 ? cell : cell.copy(Fragment.from([...before, ...(wordsIn(cell.children).length === 0 ? [] : cell.children), ...after]));

/**
 * The cells of a row that stay, each once. What is written in one that goes is put into the cell before it, or else the
 * one after, and so is what comes before the first.
 */
const keptIn = (cells: readonly Node[], { first, goes }: { first: readonly Node[]; goes: (column: string) => boolean }): { kept: Map<string, Node>; left: Node[] } => {
  const kept = new Map<string, Node>();
  let [left, last]: [Node[], string] = [[...first], ""];
  for (const cell of cells) {
    const column = columnOf(cell);
    const host = kept.get(last);
    if (column !== LOOSE && !kept.has(column) && !goes(column)) {
      kept.set(column, holding(cell, { before: left, after: [] }));
      [left, last] = [[], column];
    } else if (host === undefined) left = left.concat(wordsIn([cell]));
    else kept.set(last, holding(host, { before: [], after: wordsIn([cell]) }));
  }
  return { kept, left };
};

/** Puts what is left of a row into the last cell of the rows before it, if there is one. Returns what has no place yet. */
const putBefore = (rows: readonly Row[], left: Node[]): Node[] => {
  const cells = rows.findLast((row) => row.cells.size > 0)?.cells;
  const [column, cell] = [...(cells ?? [])].at(-1) ?? [];
  if (cells === undefined || column === undefined || cell === undefined) return left;
  cells.set(column, holding(cell, { before: [], after: left }));
  return [];
};

/** The rows of a table with the cells that stay. What is left of a row without any goes to the one before it, or else the next. */
const rowsIn = (rows: readonly Node[], goes: (column: string) => boolean): { rows: Row[]; left: Node[] } => {
  const all: Row[] = [];
  let first: Node[] = [];
  for (const node of rows) {
    const isLoose = nameOf(node) === LOOSE;
    const { kept, left } = keptIn(node.children, { first, goes: isLoose ? () => true : goes });
    first = putBefore(all, left);
    if (!isLoose) all.push({ node, cells: kept });
  }
  return { rows: all, left: first };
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
  for (const { cells } of rows) [...cells.keys()].reduce((at, column) => ordered(columns, { column, at }), 0);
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
  const places = new Map(columns.map((column, at) => [column, at]));
  const slots = rows.flatMap(({ cells }, row) =>
    [...cells].map(([column, node]) => ({ node, row, col: places.get(column) ?? 0, rowspan: 1, colspan: 1 })).toSorted((one, other) => one.col - other.col),
  );
  const taken = new Taken(slots);
  return slots.map(({ node, row, col }) => {
    const colspan = reach(Math.min(Number(node.attrs.colspan), columns.length - col), (by) => !taken.has({ row, col: col + by }));
    const isFree = (by: number): boolean => upTo(colspan).every((right) => !taken.has({ row: row + by, col: col + right }));
    const slot = { node, row, col, rowspan: reach(Math.min(Number(node.attrs.rowspan), rows.length - row), isFree), colspan };
    taken.add(slot);
    return slot;
  });
};

const isSmaller = ({ node, rowspan, colspan }: Slot): boolean => rowspan < Number(node.attrs.rowspan) || colspan < Number(node.attrs.colspan);

/**
 * The columns that someone removed while another one added a row, which still has a cell in them. It shows in the rows
 * that were there before the merge: most have lost that cell, and to no other cell, and none has just got it.
 */
const removedIn = ({ rows, columns }: Columned, { brought }: Squaring): string[] => {
  const slots = placed({ rows, columns });
  if (slots.some(isSmaller)) return [];
  const taken = new Taken(slots);
  const old = rows.map(({ node, cells }, row) => ({ id: nameOf(node), cells, row })).filter(({ id }) => !brought.has(rowKey(id)));
  return columns.filter((column, col) => {
    const lacking = old.filter(({ row }) => !taken.has({ row, col }));
    return lacking.length > 0 && lacking.length * 2 >= old.length && !old.some(({ id }) => brought.has(cellKey(id, column)));
  });
};

/** The columns that cells without one are in: those of the cells above and below them. */
const columnsIn = ({ slots }: Grid, random: Random): ((slot: Slot) => string) => {
  const known = new Map(slots.filter(({ node }) => node.attrs.column !== null).map(({ col, node }) => [col, columnOf(node)]));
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
  if (grid.slots.every(({ node }) => node.attrs.column !== null)) return table;
  const columnAt = columnsIn(grid, random);
  const slots = grid.slots.map((slot) => (slot.node.attrs.column === null ? { ...slot, node: withAttrs(slot.node, { column: columnAt(slot) }) } : slot));
  return tableOf(table, { ...grid, slots });
};

/** A cell with a text to write in. */
export const writable = (cell: Node): Node => (cell.childCount === 0 ? cell.copy(Fragment.from(cell.type.schema.node("textblock"))) : cell);

/** A cell with a place to write in, in its column. */
const completed = (slot: Slot, column: string | undefined): Slot => {
  const node = writable(slot.node);
  return { ...slot, node: node.attrs.column === column ? node : withAttrs(node, { column }) };
};

/**
 * Makes a table whole after a merge: every place of it is in one cell, and every cell is in a column. It has no more
 * than its rows and cells do, so that someone who adds a row and someone who adds or removes a column both get their
 * way. What was written in a cell that goes stays in one beside it, and of a table without rows or columns only that is left.
 */
export const squared = (table: Node, squaring: Squaring): Node[] => {
  const known = columned(table, squaring.random);
  const all = rowsIn(known.children, () => false);
  const columns = orderIn(all.rows);
  const removed = new Set(removedIn({ rows: all.rows, columns }, squaring));
  const { rows, left } = removed.size === 0 || removed.size === columns.length ? all : rowsIn(known.children, (column) => removed.has(column));
  const stay = orderIn(rows);
  if (stay.length === 0) return left;
  const grid = filled({ schema: known.type.schema, rows: rows.map(({ node }) => node), width: stay.length, slots: placed({ rows, columns: stay }) });
  const now = tableOf(known, { ...grid, slots: grid.slots.map((slot) => completed(slot, stay[slot.col])) });
  return [now.eq(table) ? table : now];
};
