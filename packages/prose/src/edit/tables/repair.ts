import { Fragment, type Node, Slice } from "prosemirror-model";
import { ReplaceStep, type Transform } from "prosemirror-transform";
import type { Random } from "../../model/ids.js";
import { type Block, blocksOf, endOf, isTable } from "../../model/places.js";
import { columned, writable } from "../../model/tables/square.js";
import { between, withAttrsSet } from "./between.js";

/** Makes a table another, from its end to its start, so that no position moves before it is used. */
const changedTo = (edit: Transform, { table, now }: { table: Block; now: Node }): void => {
  const { splices, attrs } = between({ was: table, now });
  withAttrsSet(edit, attrs);
  for (const { from, to, content } of splices.toSorted((one, other) => other.from - one.from)) edit.step(new ReplaceStep(from, to, new Slice(content, 0, 0)));
};

const allWritable = (table: Node): Node => table.copy(Fragment.from(table.children.map((row) => row.copy(Fragment.from(row.children.map(writable))))));

const hasCells = ({ children }: Node): boolean => children.some((row) => row.childCount > 0);

/**
 * Gives every cell that was just made a column, and every empty cell a text to type in, and removes a table without
 * cells. The Store makes whole what people changed at once.
 */
export const namedCells = (edit: Transform, random: Random): void => {
  for (const table of blocksOf(edit.doc).filter(({ node }) => isTable(node)).toReversed()) {
    const now = allWritable(columned(table.node, random));
    if (!hasCells(now)) edit.delete(table.pos, endOf(table));
    else if (!now.eq(table.node)) changedTo(edit, { table, now });
  }
};
