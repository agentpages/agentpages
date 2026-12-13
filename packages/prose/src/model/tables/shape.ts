import { Fragment, type Schema } from "prosemirror-model";
import { least, most } from "../numbers.js";
import { isBlank } from "../places.js";
import { blankCell, covers, filled, type Grid, isBlankCell, placesOf, type Slot } from "./grid.js";

export type Axis = "row" | "col";

/** Some rows, or some columns, that follow each other. */
export interface Lines {
  axis: Axis;
  at: number;
  count: number;
}

const SPANS = { row: "rowspan", col: "colspan" } as const;

const resized = (grid: Grid, { axis, at, count }: Lines): Omit<Grid, "slots"> => {
  if (axis === "col") return { schema: grid.schema, rows: grid.rows, width: grid.width + count };
  const come = Array.from({ length: count }, () => grid.schema.node("row"));
  return { schema: grid.schema, rows: [...grid.rows.slice(0, at), ...come, ...grid.rows.slice(at + Math.max(0, -count))], width: grid.width };
};

const pushed = (slot: Slot, { axis, at, count }: Lines): Slot => {
  const span = SPANS[axis];
  if (slot[axis] >= at) return { ...slot, [axis]: slot[axis] + count };
  return slot[axis] + slot[span] > at ? { ...slot, [span]: slot[span] + count } : slot;
};

/** Puts empty rows or columns before one. A cell that is on both sides of them gets wider. */
export const withLines = (grid: Grid, lines: Lines): Grid => filled({ ...resized(grid, lines), slots: grid.slots.map((slot) => pushed(slot, lines)) });

const pulled = (slot: Slot, { axis, at, count }: Lines): Slot[] => {
  const span = SPANS[axis];
  const [start, end] = [slot[axis], slot[axis] + slot[span]];
  const gone = Math.max(0, Math.min(end, at + count) - Math.max(start, at));
  const before = Math.max(0, Math.min(start, at + count) - at);
  return gone === slot[span] ? [] : [{ ...slot, [axis]: start - before, [span]: slot[span] - gone }];
};

/** Takes rows or columns out. A cell that is in others too gets narrower. */
export const withoutLines = (grid: Grid, lines: Lines): Grid => ({
  ...resized(grid, { ...lines, count: -lines.count }),
  slots: grid.slots.flatMap((slot) => pulled(slot, lines)),
});

/** Where some cells are: their first row and column, and how many. */
export type TableArea = Omit<Slot, "node" | "at">;

/** The smallest area with some cells in it, and every cell that reaches into it. */
export const areaOf = (grid: Grid, slots: readonly TableArea[]): TableArea => {
  const [row, col] = [least(slots.map((slot) => slot.row)), least(slots.map((slot) => slot.col))];
  const rowspan = most(slots.map((slot) => slot.row + slot.rowspan)) - row;
  const colspan = most(slots.map((slot) => slot.col + slot.colspan)) - col;
  const area = { row, col, rowspan, colspan };
  const inside = slotsIn(grid, area);
  return inside.length > slots.length ? areaOf(grid, inside) : area;
};

/** The cells that reach into an area. */
export const slotsIn = ({ slots }: Grid, area: TableArea): Slot[] =>
  slots.filter((slot) => slot.row < area.row + area.rowspan && area.row < slot.row + slot.rowspan && slot.col < area.col + area.colspan && area.col < slot.col + slot.colspan);

/** The texts of some cells in one. */
const textsOf = (slots: readonly Pick<Slot, "node">[], schema: Schema): Fragment => {
  const texts = slots.filter(({ node }) => !isBlankCell(node)).flatMap(({ node }) => node.children.filter((block) => !isBlank(block)));
  return Fragment.from(texts.length === 0 ? [schema.node("textblock")] : texts);
};

/** Makes the cells of an area one, which is the first of them and has the texts of all. */
export const merged = (grid: Grid, area: TableArea): Grid => {
  const [first, ...more] = slotsIn(grid, area).toSorted((one, other) => one.row - other.row || one.col - other.col);
  if (first === undefined) return grid;
  const node = more.every((slot) => isBlankCell(slot.node)) ? first.node : first.node.copy(textsOf([first, ...more], grid.schema));
  return { ...grid, slots: [...grid.slots.filter((slot) => slot !== first && !more.includes(slot)), { ...first, ...area, node }] };
};

/** Makes a cell one of a row and a column again. */
export const unmerged = (grid: Grid, cell: TableArea): Grid => ({
  ...grid,
  slots: [
    ...grid.slots.map((slot) => (covers(slot, cell) ? { ...slot, rowspan: 1, colspan: 1 } : slot)),
    ...placesOf(cell).slice(1).map((place) => Object.assign(place, { node: blankCell(grid.schema), rowspan: 1, colspan: 1 })),
  ],
});
