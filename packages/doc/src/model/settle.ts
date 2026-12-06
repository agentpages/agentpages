import type { Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import { newIndexes } from "./order.js";
import { groupedBy, nested, type NestedRow, type Row, rowsOf } from "./outline.js";
import { PlaceStep, type Placing } from "./place-step.js";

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
  const parents = new Map(nested(rowsOf(before)).map(({ id, parent }) => [id, parent]));
  const stayed = ({ id, parent }: NestedRow): boolean => parents.get(id) === parent;
  const indexes = new Map([...groupedBy(rows, ({ parent }) => parent).values()].flatMap((siblings) => newIndexes(siblings, { stayed, random })));
  return rows.map((row) => ({ ...row, index: indexes.get(row) ?? row.index }));
};

const placingsOf = ({ node, pos, id, depth, index }: Row): Placing[] => {
  const changed = Object.entries({ id, depth, index }).filter(([name, value]) => node.attrs[name] !== value);
  return changed.length === 0 ? [] : [{ pos, attrs: Object.fromEntries(changed) }];
};

/**
 * Ends an edit of a document: gives every new block an id and an index, one of two blocks with the same id another
 * one, every block a depth it can have, and a new index to the blocks that no longer sort where they are. Nothing
 * else changes. It adds one step at most, which moves no position.
 */
export const settle = (edit: Transform, settling: Settling): void => {
  const placings = sorted(nested(identified(rowsOf(edit.doc), settling)), settling).flatMap(placingsOf);
  if (placings.length > 0) edit.step(new PlaceStep(placings));
};
