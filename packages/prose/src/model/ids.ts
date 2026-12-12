import type { Transform } from "prosemirror-transform";
import type { Node } from "prosemirror-model";

const LETTERS = "abcdefghjkmnpqrstuvwxyz";
const CHARACTERS = `${LETTERS}23456789`;

/** A number from 0 to 1, 1 excluded. */
export type Random = () => number;

const pick = (characters: string, random: Random): string => characters.charAt(Math.floor(random() * characters.length));

/** What an id looks like. */
export const ID: string = `[${LETTERS}][${CHARACTERS}]{4}`;

/** Five characters, the first a letter so that no id reads as a number. */
const anId = (random: Random): string => pick(LETTERS, random) + Array.from({ length: 4 }, () => pick(CHARACTERS, random)).join("");

/** An id that is not taken. */
export const freshId = (taken: ReadonlySet<unknown>, random: Random): string => {
  const id = anId(random);
  return taken.has(id) ? freshId(taken, random) : id;
};

/** Gives a node another id, and returns it. */
const renamed = (edit: Transform, { node, pos, id }: { node: Node; pos: number; id: string }): string => {
  edit.setNodeAttribute(pos, "id", id);
  if (typeof node.attrs.split === "string") edit.setNodeAttribute(pos, "split", null);
  return id;
};

/**
 * Gives an id to every block and row that has none, and another one to one whose id an earlier one has. A block with
 * the id of another is a copy, whose letters came from nowhere: it loses its `split`. No position moves.
 */
export const repairIds = (edit: Transform, random: Random): void => {
  const named: { node: Node; id: unknown; pos: number }[] = [];
  edit.doc.descendants((node, pos) => {
    if (node.attrs.id !== undefined) named.push({ node, id: node.attrs.id, pos });
  });
  const taken = new Set<unknown>(named.map(({ id }) => id));
  const seen = new Set<unknown>([null]);
  for (const { node, id, pos } of named) {
    if (seen.has(id)) taken.add(renamed(edit, { node, pos, id: freshId(taken, random) }));
    seen.add(id);
  }
};
