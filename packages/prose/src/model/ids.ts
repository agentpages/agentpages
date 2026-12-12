import type { Transform } from "prosemirror-transform";
import { LOOSE } from "./flat.js";
import { type Block, blocksOf } from "./places.js";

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

/** The ids that blocks have, and where new ones come from. */
export interface Naming {
  taken: Set<unknown>;
  random: Random;
}

/** An id that no block has yet, for one. */
export const named = ({ taken, random }: Naming): string => {
  const id = freshId(taken, random);
  taken.add(id);
  return id;
};

/** Gives a block another id, and returns it. */
const renamed = (edit: Transform, { block: { pos }, id }: { block: Block; id: string }): string => {
  edit.setNodeAttribute(pos, "id", id);
  return id;
};

/** Gives an id to every block that has none, and another one to a block whose id an earlier block has. No position moves. */
export const repairIds = (edit: Transform, random: Random): void => {
  const blocks = blocksOf(edit.doc);
  const taken = new Set<unknown>(blocks.map(({ node }): unknown => node.attrs.id));
  const seen = new Set<unknown>([null, LOOSE]);
  for (const block of blocks) {
    const { id } = block.node.attrs;
    if (seen.has(id)) taken.add(renamed(edit, { block, id: freshId(taken, random) }));
    seen.add(id);
  }
};
