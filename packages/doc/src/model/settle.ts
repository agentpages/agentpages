import type { Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import { ordered } from "./order.js";
import { groupedBy, nested, type NestedRow, parentsIn, type Row, rowsOf } from "./outline.js";

export interface Settling {
  /** The document before the edit, as `docOf` or `settle` left it. */
  before: Node;
  /** A new id, unlike any other. */
  ids: () => string;
  /** A number from 0 to 1, 1 excluded. */
  random: () => number;
}

/** Of the blocks an edit left with one id, the one that has not changed. The first, when all of them have. */
const original = (copies: Row[], was: Node | undefined): Row | undefined =>
  copies.find(({ node }) => was?.eq(node) === true) ?? copies[0];

const identified = (rows: Row[], { before, ids }: Settling): Row[] => {
  const was = new Map(rowsOf(before).map(({ id, node }) => [id, node]));
  const originals = new Set([...groupedBy(rows, ({ id }) => id)].map(([id, copies]) => original(copies, was.get(id))));
  return rows.map((row) => (row.id !== "" && originals.has(row) ? row : { ...row, id: ids(), index: "" }));
};

const sorted = (rows: NestedRow[], { before, random }: Settling): NestedRow[] => {
  const parents = parentsIn(before);
  const stayed = ({ id, parent }: NestedRow): boolean => parents.get(id) === parent;
  return [...groupedBy(rows, ({ parent }) => parent).values()].flatMap((siblings) => ordered(siblings, { stayed, random }));
};

/** Gives the block that is at a row the id, depth and index of the row. */
export const place = (edit: Transform, { node, pos, id, depth, index }: Row): void => {
  for (const [name, value] of Object.entries({ id, depth, index })) {
    if (node.attrs[name] !== value) edit.setNodeAttribute(pos, name, value);
  }
};

/**
 * Ends an edit of a document: gives every new block an id and an index, one of two blocks with the same id another
 * one, every block a depth it can have, and a new index to the blocks that no longer sort where they are. Nothing
 * else changes.
 */
export const settle = (edit: Transform, settling: Settling): void => {
  const rows = sorted(nested(identified(rowsOf(edit.doc), settling)), settling);
  for (const row of rows) place(edit, row);
};
