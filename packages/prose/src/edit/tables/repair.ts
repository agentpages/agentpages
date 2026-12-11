import { type Node, Slice } from "prosemirror-model";
import { ReplaceStep, type Transform } from "prosemirror-transform";
import { type Random, repairIds } from "../../model/ids.js";
import { blocksOf, endOf, isTable } from "../../model/places.js";
import { squared } from "../../model/tables/square.js";
import { between, withAttrsSet } from "./between.js";

/** What a document is repaired with: what it was before a merge, and a source of new ids. */
export interface Repairing {
  before?: Node;
  random: Random;
}

const tableIn = (doc: Node | undefined, id: unknown): Node | undefined => doc?.children.find((node) => isTable(node) && node.attrs.id === id);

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
      const { splices, attrs } = between({ was: table, now });
      withAttrsSet(edit, attrs);
      for (const { from, to, content } of splices.toSorted((one, other) => other.from - one.from)) edit.step(new ReplaceStep(from, to, new Slice(content, 0, 0)));
    }
  }
  repairIds(edit, random);
};
