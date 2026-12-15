import type { Node } from "prosemirror-model";
import { type Grid, gridOf, isBlankCell, type GridSlot, tableOf } from "../../model/tables/grid.js";
import { merged, slotsIn } from "../../model/tables/shape.js";
import { withAttrs } from "../../model/places.js";
import { retexted } from "./content.js";

/** A new cell in the place of an old one: what the old one is, but its alignment and its words. */
const inPlaceOf = (slot: GridSlot, old: GridSlot | undefined): GridSlot => {
  if (old === undefined) return slot;
  const align: unknown = slot.node.attrs.align;
  const cell = withAttrs(old.node, { align, colspan: 1, rowspan: 1 });
  return { ...slot, node: retexted(cell, slot.node.children) };
};

/** Merges again the cells that were merged, where what took their place is empty. */
const mergedAgain = (grid: Grid, was: Grid): Grid =>
  was.slots.reduce((now, area) => (slotsIn(now, area).slice(1).every(({ node }) => isBlankCell(node)) ? merged(now, area) : now), grid);

/**
 * A table written anew in the place of another. When it has as many rows and columns, it keeps what Markdown cannot
 * say: the ids of rows and columns and texts, fills, widths, and merged cells over places it leaves empty.
 */
export const tableSucceeding = (now: Node, was: Node): Node => {
  const [before, after] = [gridOf(was), gridOf(now)];
  if (before.rows.length !== after.rows.length || before.width !== after.width) return now;
  const oldAt = (slot: GridSlot): GridSlot | undefined => before.slots.find((one) => one.row === slot.row && one.col === slot.col);
  const grid = { ...after, rows: before.rows, slots: after.slots.map((slot) => inPlaceOf(slot, oldAt(slot))) };
  return tableOf(now, mergedAgain(grid, before));
};
