import { type Block, idOf } from "./places.js";
import { Refused } from "./refusal.js";

/** An id without what a line of a read has around it. */
const bare = (id: string): string => /[^@\s]+/u.exec(id)?.[0] ?? id;

/** The block with an id. */
export const blockNamed = (blocks: readonly Block[], id: string): Block => {
  const block = blocks.find(({ node }) => idOf(node) === bare(id));
  if (block === undefined) {
    throw new Refused("block_gone", { message: `There is no block ${bare(id)}. It was removed or replaced; read the outline for the ids there are now.` });
  }
  return block;
};
