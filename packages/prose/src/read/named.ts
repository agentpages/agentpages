import { insteadOf } from "@agentpages/protocol";
import { hashIn } from "../model/hash.js";
import { type Block, idOf } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import { cut } from "../model/text.js";
import { outlineOf } from "./lines.js";

/** An id without what a line of a read has around it. */
const bare = (id: string): string => /[^@\s]+/u.exec(id)?.[0] ?? id;

const gone = (blocks: readonly Block[], id: string): Refused => {
  const hashed = blocks.find((block) => hashIn(blocks, block) === id);
  const hint = hashed === undefined ? insteadOf(id, blocks.map(({ node }) => idOf(node))) : `That is the hash of block ${idOf(hashed.node)}: send its id.`;
  return new Refused("block_gone", { message: `There is no block ${cut(id, 60)} now. ${hint} current has how each block starts.`, current: outlineOf(blocks) });
};

/** The block with an id. */
export const blockNamed = (blocks: readonly Block[], id: string): Block => {
  const block = blocks.find(({ node }) => idOf(node) === bare(id));
  if (block === undefined) throw gone(blocks, bare(id));
  return block;
};
