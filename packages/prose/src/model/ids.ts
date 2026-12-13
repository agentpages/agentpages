import type { Transform } from "prosemirror-transform";
import { LOOSE } from "./flat.js";
import { blocksOf } from "./places.js";

const LETTERS = "abcdefghjkmnpqrstuvwxyz";
const CHARACTERS = `${LETTERS}23456789`;

/** A number from 0 to 1, 1 excluded. */
export type Random = () => number;

const pick = (characters: string, random: Random): string => characters.charAt(Math.floor(random() * characters.length));

/** Five characters, the first a letter so that no id reads as a number. */
const anId = (random: Random): string => pick(LETTERS, random) + Array.from({ length: 4 }, () => pick(CHARACTERS, random)).join("");

/** An id that is not taken yet, and is from now on. */
export const freshId = (taken: Set<unknown>, random: Random): string => {
  const id = anId(random);
  if (taken.has(id)) return freshId(taken, random);
  taken.add(id);
  return id;
};

/** Gives an id to every block that has none, and another one to a block whose id an earlier block has. No position moves. */
export const repairIds = (edit: Transform, random: Random): void => {
  const blocks = blocksOf(edit.doc);
  const taken = new Set<unknown>(blocks.map(({ node }): unknown => node.attrs.id));
  const seen = new Set<unknown>([null, LOOSE]);
  for (const block of blocks) {
    const { id } = block.node.attrs;
    if (seen.has(id)) edit.setNodeAttribute(block.pos, "id", freshId(taken, random));
    seen.add(id);
  }
};
