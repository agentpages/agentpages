import type { Transform } from "prosemirror-transform";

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

/** Gives an id to every block and row that has none, and another one to one whose id an earlier one has. No position moves. */
export const repairIds = (edit: Transform, random: Random): void => {
  const named: { id: unknown; pos: number }[] = [];
  edit.doc.descendants(({ attrs }, pos) => {
    if (attrs.id !== undefined) named.push({ id: attrs.id, pos });
  });
  const taken = new Set<unknown>(named.map(({ id }) => id));
  const seen = new Set<unknown>([null]);
  for (const { id, pos } of named) {
    if (seen.has(id)) {
      const fresh = freshId(taken, random);
      taken.add(fresh);
      edit.setNodeAttribute(pos, "id", fresh);
    }
    seen.add(id);
  }
};
