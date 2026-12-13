import type { Node } from "prosemirror-model";
import { type Grid, gridOf, isBlankCell, type Slot, slotAt, tableOf } from "../../model/tables/grid.js";
import { merged, slotsIn } from "../../model/tables/shape.js";
import { withAttrs } from "../../model/places.js";
import { retexted } from "./content.js";

/** A new cell in the place of an old one: what the old one is, but its alignment and its words. */
const inPlaceOf: Succeeding = (slot, old) => {
  if (old === undefined || old.row !== slot.row || old.col !== slot.col) return slot;
  const align: unknown = slot.node.attrs.align;
  const cell = withAttrs(old.node, { align, colspan: 1, rowspan: 1 });
  return { ...slot, node: retexted(cell, slot.node.children) };
};

/** What a cell is when it takes the place of an old one, if there was one that began there. */
type Succeeding = (slot: Slot, old: Slot | undefined) => Slot;

/** A table in the place of another. When it has as many rows and columns, its rows have the ids of those, and its cells succeed the cells there. */
const inPlace = ([now, was]: [Node, Node], { cell, all = (grid) => grid }: { cell: Succeeding; all?: (grid: Grid, before: Grid) => Grid }): Node => {
  const [before, after] = [gridOf(was), gridOf(now)];
  if (before.rows.length !== after.rows.length || before.width !== after.width) return now;
  return tableOf(now, all({ ...after, rows: before.rows, slots: after.slots.map((slot) => cell(slot, slotAt(before, slot))) }, before));
};

/** Merges again the cells that were merged, where what took their place is empty. */
const mergedAgain = (grid: Grid, was: Grid): Grid =>
  was.slots
    .filter(({ rowspan, colspan }) => rowspan > 1 || colspan > 1)
    .reduce((now, area) => {
      const [first, ...covered] = slotsIn(now, area).toSorted((one, other) => one.row - other.row || one.col - other.col);
      return first !== undefined && first.row === area.row && first.col === area.col && covered.every(({ node }) => isBlankCell(node)) ? merged(now, area) : now;
    }, grid);

/**
 * A table written anew in the place of another. When it has as many rows and columns, it keeps what Markdown cannot
 * say: the ids of rows and columns and texts, fills, widths, and merged cells over places it leaves empty.
 */
export const tableSucceeding = (now: Node, was: Node): Node => inPlace([now, was], { cell: inPlaceOf, all: mergedAgain });

/** A new cell that says all it is, in the place of an old one: its column and its texts have the ids of those. */
const namedAs: Succeeding = (slot, old) => {
  if (old === undefined || old.row !== slot.row || old.col !== slot.col) return slot;
  const column: unknown = old.node.attrs.column;
  return { ...slot, node: withAttrs(retexted(old.node, slot.node.children), { ...slot.node.attrs, column }) };
};

/** A table that says all it is, written in the place of another. When it has as many rows and columns, those keep their ids, and so do the texts. */
export const tableNamedAs = (now: Node, was: Node): Node => inPlace([now, was], { cell: namedAs });
