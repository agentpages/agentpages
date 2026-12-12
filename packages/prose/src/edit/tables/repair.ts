import { Fragment, type Node, Slice } from "prosemirror-model";
import { ReplaceStep, Transform } from "prosemirror-transform";
import { type Random, repairIds } from "../../model/ids.js";
import { type Block, blocksOf, endOf, isTable, lettersOf, textblock } from "../../model/places.js";
import { columned, squared } from "../../model/tables/square.js";
import { textsOf } from "../../model/tables/shape.js";
import { between, withAttrsSet } from "./between.js";

/** What a document is repaired with: the tables a merge changed as they were before it, and a source of new ids. */
export interface Repairing {
  before?: readonly Node[];
  random: Random;
}

/** Makes a table another, from its end to its start, so that no position moves before it is used. */
const changedTo = (edit: Transform, { table, now }: { table: Block; now: Node }): void => {
  const { splices, attrs } = between({ was: table, now });
  withAttrsSet(edit, attrs);
  for (const { from, to, content } of splices.toSorted((one, other) => other.from - one.from)) edit.step(new ReplaceStep(from, to, new Slice(content, 0, 0)));
};

const tableIn = (tables: readonly Node[] | undefined, id: unknown): Node | undefined => tables?.find((node) => node.attrs.id === id);

/**
 * Repairs every table, last first, and then gives an id of its own to every block and row. Nothing in a table that stays
 * changes to Yjs.
 */
export const repaired = (edit: Transform, { before, random }: Repairing): void => {
  repairIds(edit, random);
  for (const table of blocksOf(edit.doc).filter(({ node }) => isTable(node)).toReversed()) {
    const now = squared(table.node, { before: tableIn(before, table.node.attrs.id), random });
    if (now === undefined) edit.delete(table.pos, endOf(table));
    else if (now !== table.node) {
      changedTo(edit, { table, now });
    }
  }
  repairIds(edit, random);
};

/**
 * Gives every cell that a person made a column, and every empty cell a text to type in. It changes nothing else, so an
 * editor runs it on its own changes and leaves the rest of a repair to the Store.
 */
export const namedCells = (edit: Transform, random: Random): void => {
  for (const table of blocksOf(edit.doc).filter(({ node }) => isTable(node)).toReversed()) {
    const named = columned(table.node, random);
    const now = named.copy(Fragment.from(named.children.map((row) => row.copy(Fragment.from(row.children.map((cell) => (cell.childCount === 0 ? cell.copy(textsOf([], cell.type.schema)) : cell)))))));
    if (!now.eq(table.node)) {
      changedTo(edit, { table, now });
    }
  }
};

/** What a document becomes after a merge: first every block with an id of its own, and then with lost texts at its end and its tables whole. */
export const mendedAfterMerge = (doc: Node, { lost, before, random }: Repairing & { lost: readonly string[] }): { named: Node; now: Node } => {
  const named = new Transform(doc);
  repairIds(named, random);
  const edit = new Transform(named.doc);
  edit.insert(doc.content.size, lost.map((text) => textblock({}, lettersOf(text, []))));
  repaired(edit, { ...(before === undefined ? {} : { before }), random });
  return { named: named.doc, now: edit.doc };
};
