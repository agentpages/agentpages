import type { DocAttrs, DocCellAttrs, DocLook, DocOp, DocStyles } from "@agentpages/protocol";
import type { Attrs } from "prosemirror-model";
import { withAttrs } from "../../model/places.js";
import { Refused } from "../../model/refusal.js";
import { type Grid, type Slot, textsIn } from "../../model/tables/grid.js";
import { type Area, areaOf, merged, slotsIn, unmerged } from "../../model/tables/shape.js";
import { COLUMN_WIDTHS } from "../../model/schema.js";
import type { OpChange } from "../change.js";
import { styled } from "../format.js";
import { type Cells, shapeOf, tableChange } from "./place.js";

type Asked = DocAttrs & DocCellAttrs & DocLook;

type SetOp = Extract<DocOp, { op: "set" }>;

const wrong = (message: string): Refused => new Refused("wrong_target", { message });

const KNOWN = new Set(["align", "color", "header", "width", "colspan", "rowspan"]);

const ALIGNS: Record<string, string | null> = { left: null, justify: null, center: "center", right: "right" };

const [NARROWEST, WIDEST] = COLUMN_WIDTHS;

/** The attributes that every cell named gets. */
const attrsFor = ({ align, color }: Asked): Attrs => ({
  ...(align === undefined ? {} : { align: ALIGNS[align] }),
  ...(color === undefined ? {} : { color: color === false ? null : color }),
});

/** The width that every cell in a named column gets. */
const widthFor = ({ width }: Asked): Attrs => {
  if (typeof width === "string") throw wrong("The `width` of a column is a number of pixels.");
  return width === undefined ? {} : { width: Math.min(WIDEST, Math.max(NARROWEST, width)) };
};

const isAlike = (one: Area, other: Area): boolean => one.row === other.row && one.col === other.col && one.rowspan === other.rowspan && one.colspan === other.colspan;

/** A grid in which a cell is in as many rows and columns as asked. */
const spanning = (grid: Grid, { cell, colspan, rowspan }: { cell: Slot; colspan: number; rowspan: number }): Grid => {
  const area = { row: cell.row, col: cell.col, colspan, rowspan };
  if (area.row + rowspan > grid.rows.length || area.col + colspan > grid.width) throw wrong(`The table has ${shapeOf(grid)}. A cell cannot be in more.`);
  const apart = unmerged(grid, cell);
  if (!isAlike(areaOf(apart, slotsIn(apart, area)), area)) throw wrong("That cuts another merged cell in two. Split that one first, with `colspan` and `rowspan` 1.");
  return merged(apart, area);
};

const spansSet = ({ grid, cell }: Cells, { colspan, rowspan }: Asked): Grid => {
  if (colspan === undefined && rowspan === undefined) return grid;
  if (cell === undefined) throw wrong("`colspan` and `rowspan` are of one cell. Name its `row` and `col`.");
  return spanning(grid, { cell, colspan: colspan ?? cell.colspan, rowspan: rowspan ?? cell.rowspan });
};

/** Sets what cells are: their colour, how they are aligned, how wide their columns are, and how many places they take. */
export const cellsSet = (cells: Cells, { op: _op, target: _target, ...asked }: SetOp): OpChange => {
  const stray = Object.keys(asked).find((name) => !KNOWN.has(name));
  if (stray !== undefined) throw wrong(`Cells have no \`${stray}\`. They have align, color, width, colspan and rowspan, and a table has header.`);
  const named = new Set(cells.slots.map(({ node }) => node));
  const columns = new Set(cells.slots.filter(({ colspan }) => colspan === 1).map(({ col }) => col));
  const restyled = (slot: Slot): Slot => {
    const attrs = { ...(named.has(slot.node) ? attrsFor(asked) : {}), ...(columns.has(slot.col) && slot.colspan === 1 ? widthFor(asked) : {}) };
    return { ...slot, node: withAttrs(slot.node, attrs) };
  };
  const { slots, ...grid } = spansSet(cells, asked);
  return tableChange(cells, { grid: { ...grid, slots: slots.map(restyled) }, ...(asked.header === undefined ? {} : { attrs: { header: asked.header } }) });
};

/** Styles the words of cells. */
export const cellsFormatted = ({ table, slots }: Cells, styles: DocStyles): OpChange => styled(slots.flatMap((slot) => textsIn(table, slot)), styles);
