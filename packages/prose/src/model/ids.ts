import { Fragment, type Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import { LOOSE } from "./flat.js";

const LETTERS = "abcdefghjkmnpqrstuvwxyz";
const CHARACTERS = `${LETTERS}23456789`;

/** A number from 0 to 1, 1 excluded. */
export type Random = () => number;

const pick = (characters: string, random: Random): string => characters.charAt(Math.floor(random() * characters.length));

/** What an id looks like. */
export const ID: string = `[${LETTERS}][${CHARACTERS}]{4}`;

/** Five characters, the first a letter so that no id reads as a number. */
const anId = (random: Random): string => pick(LETTERS, random) + Array.from({ length: 4 }, () => pick(CHARACTERS, random)).join("");

/** An id that is not taken yet, and is from now on. */
export const freshId = (taken: Set<unknown>, random: Random): string => {
  const id = anId(random);
  if (taken.has(id)) return freshId(taken, random);
  taken.add(id);
  return id;
};

/** The ids that blocks and rows have, and where new ones come from. */
export interface Naming {
  taken: Set<unknown>;
  random: Random;
}

/** An id that no block has yet, for one. */
export const named = ({ taken, random }: Naming): string => freshId(taken, random);

/** Every id in a document, and where it is. */
const idsIn = (doc: Node): { id: unknown; pos: number; isRow: boolean }[] => {
  const ids = new Map<number, { id: unknown; pos: number; isRow: boolean }>();
  doc.descendants((node, pos) => {
    if (node.attrs.id !== undefined) ids.set(pos, { id: node.attrs.id, pos, isRow: node.type.name === "row" });
    return !node.isTextblock;
  });
  return [...ids.values()];
};

export const namingIn = (doc: Node, random: Random): Naming => ({ taken: new Set(idsIn(doc).map(({ id }) => id)), random });

/** A block or a row with an id, and so is all that is in it. */
export const identified = (node: Node, naming: Naming): Node => {
  if (node.isLeaf || node.isTextblock) return node.attrs.id === null ? node.type.create({ ...node.attrs, id: named(naming) }, node.content) : node;
  const attrs = node.attrs.id === null ? { ...node.attrs, id: named(naming) } : node.attrs;
  return node.type.create(attrs, Fragment.from(node.children.map((child) => identified(child, naming))));
};

/**
 * Gives an id to every block and row that has none, and another one to one whose id an earlier one has. What stands in
 * a table before its first row is left to the Store. No position moves.
 */
export const repairIds = (edit: Transform, random: Random): void => {
  const naming = namingIn(edit.doc, random);
  const seen = new Set<unknown>([null, LOOSE]);
  for (const { id, pos, isRow } of idsIn(edit.doc)) {
    if (seen.has(id) && !(isRow && id === LOOSE)) edit.setNodeAttribute(pos, "id", named(naming));
    seen.add(id);
  }
};
