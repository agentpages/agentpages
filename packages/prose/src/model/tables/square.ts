import { Fragment, type Node } from "prosemirror-model";
import { LOOSE, nameOf } from "../flat.js";
import { freshId, type Random } from "../ids.js";
import { cellKey, rowKey } from "../pieces.js";
import { isBlank, runOf, withAttrs } from "../places.js";
import { coversOf, isSameCover } from "../spans.js";
import { filled, type Grid, gridOf, type GridSlot, tableOf, Taken, upTo } from "./grid.js";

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

/** The last cell of a row, and its column. */
const lastOf = (cells: Map<string, Node>): [string, Node] | undefined => [...cells].at(-1);

/** A cell with what was written in others before and after it. */
const holding = (cell: Node, { before, after }: { before: readonly Node[]; after: readonly Node[] }): Node => {
  const content = [...before, ...(wordsIn(cell.children).length === 0 ? [] : cell.children), ...after];
  return content.length === 0 ? cell : cell.copy(Fragment.from(content));
};

/** A cell that is there twice, with the threads of the one that goes. */
const commentedAs = (cell: Node, twin: Node): Node => {
  const come = coversOf(twin).filter((cover) => cover.kind === "comment" && !coversOf(cell).some((has) => isSameCover(has, cover)));
  return come.length === 0 ? cell : withAttrs(cell, { spans: [...coversOf(cell), ...come] });
};

/** Puts what is left into the last cell of some rows, if there is one. Returns what has no place yet. */
const putInto = (rows: readonly Map<string, Node>[], left: Node[]): Node[] => {
  for (const cells of rows.toReversed()) {
    const last = lastOf(cells);
    if (last === undefined) continue;
    cells.set(last[0], holding(last[1], { before: [], after: left }));
    return [];
  }
  return left;
};

/**
 * The cells of a row that stay, each once, with the threads of both where one is there twice. What is written in one that
 * goes is put into the cell before it, or else the one after, and so is what comes before the first.
 */
const keptIn = (cells: readonly Node[], { first, removed }: { first: readonly Node[]; removed: ReadonlySet<string> }): { kept: Map<string, Node>; left: Node[] } => {
  const kept = new Map<string, Node>();
  let left = [...first];
  for (const cell of cells) {
    const column = columnOf(cell);
    const twin = kept.get(column);
    if (twin !== undefined) kept.set(column, commentedAs(twin, cell));
    if (column !== LOOSE && twin === undefined && !removed.has(column)) {
      kept.set(column, holding(cell, { before: left, after: [] }));
      left = [];
    } else left = putInto([kept], [...left, ...wordsIn([cell])]);
  }
  return { kept, left };
};

/** The rows of a table with the cells that stay. What is left of a row without any goes to the one before it, or else the next. */
const rowsIn = (rows: readonly Node[], removed: ReadonlySet<string>): { rows: Row[]; left: Node[] } => {
  const all: Row[] = [];
  let first: Node[] = [];
  for (const node of rows) {
    if (nameOf(node) === LOOSE) {
      first = first.concat(wordsIn(node.children));
    } else {
      const { kept, left } = keptIn(node.children, { first, removed });
      first = putInto(all.map(({ cells }) => cells), left);
      all.push({ node, cells: kept });
    }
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
const placed = ({ rows, columns }: Columned): GridSlot[] => {
  const places = new Map(columns.map((column, at) => [column, at]));
  const slots = rows.flatMap(({ cells }, row) =>
    [...cells].map(([column, node]) => ({ node, row, col: places.get(column) ?? 0, rowspan: 1, colspan: 1 })),
  );
  const taken = new Taken(slots);
  return slots.map(({ node, row, col }) => {
    const colspan = reach(Math.min(Number(node.attrs.colspan), columns.length - col), (by) => !taken.has({ row, col: col + by }));
    const isFree = (by: number): boolean => upTo(colspan).every((right) => !taken.has({ row: row + by, col: col + right }));
    const slot = { node, row, col, rowspan: reach(Number(node.attrs.rowspan), isFree), colspan };
    taken.add(slot);
    return slot;
  });
};

const isSmaller = ({ node, rowspan, colspan }: GridSlot): boolean => rowspan < Number(node.attrs.rowspan) || colspan < Number(node.attrs.colspan);

/**
 * The columns that someone removed while another one added a row, which still has a cell in them. It shows in the rows
 * that were there before the merge: most have lost that cell, and to no other cell, and none has just got it.
 */
const removedIn = ({ rows, columns }: Columned, { brought }: Squaring): string[] => {
  const slots = placed({ rows, columns });
  const isCut = slots.some(isSmaller);
  const taken = new Taken(slots);
  const old = rows.map(({ node, cells }, row) => ({ id: nameOf(node), cells, row })).filter(({ id }) => !brought.has(rowKey(id)));
  return columns.filter((column, col) => {
    const lacking = old.filter(({ row }) => !taken.has({ row, col }));
    return !isCut && lacking.length * 2 >= old.length && !old.some(({ id }) => brought.has(cellKey(id, column)));
  });
};

/** The columns that cells without one are in: those of the cells above and below them. */
const columnsIn = ({ slots }: Grid, random: Random): ((slot: GridSlot) => string) => {
  const known = new Map(slots.filter(({ node }) => node.attrs.column !== null).map(({ col, node }) => [col, columnOf(node)]));
  const taken = new Set<string>(known.values());
  return ({ col }) => {
    const column = known.get(col) ?? freshId(taken, random);
    known.set(col, column);
    return column;
  };
};

/** A table with a column for every cell. Nothing else in it changes. */
export const columned = (table: Node, random: Random): Node => {
  const grid = gridOf(table);
  const columnAt = columnsIn(grid, random);
  const slots = grid.slots.map((slot) => (slot.node.attrs.column === null ? { ...slot, node: withAttrs(slot.node, { column: columnAt(slot) }) } : slot));
  return tableOf(table, { ...grid, slots });
};

/** A cell with a text to write in. */
export const writable = (cell: Node): Node => (cell.childCount === 0 ? cell.copy(Fragment.from(cell.type.schema.node("textblock"))) : cell);

/** A cell with a place to write in, in its column. */
const completed = (slot: GridSlot, column: string | undefined): GridSlot => ({ ...slot, node: withAttrs(writable(slot.node), { column }) });

/**
 * Makes a table whole after a merge: every place of it is in one cell, and every cell is in a column. It has no more
 * than its rows and cells do, so that someone who adds a row and someone who adds or removes a column both get their
 * way. What was written in a cell that goes stays in one beside it, and of a table without rows or columns only that is left.
 */
export const squared = (table: Node, squaring: Squaring): Node[] => {
  const known = columned(table, squaring.random);
  const all = rowsIn(known.children, new Set());
  const columns = orderIn(all.rows);
  const removed = new Set(removedIn({ rows: all.rows, columns }, squaring));
  const { rows, left } = removed.size === columns.length ? all : rowsIn(known.children, removed);
  const stay = orderIn(rows);
  if (stay.length === 0) return left;
  const grid = filled({ schema: known.type.schema, rows: rows.map(({ node }) => node), width: stay.length, slots: placed({ rows, columns: stay }) });
  const now = tableOf(known, { ...grid, slots: grid.slots.map((slot) => completed(slot, stay[slot.col])) });
  return [now.eq(table) ? table : now];
};
