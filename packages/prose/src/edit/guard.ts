import type { DocGuard } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { hashIn, hashOf } from "../model/hash.js";
import { type Block, blocksOf, isBlank, wholes } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import { schema } from "../model/schema.js";
import { viewIn } from "../read/lines.js";
import { type Blocks, namedIn } from "./target.js";

/** Whether nobody's words are in a block. */
const isSpare = ({ node }: Block): boolean => node.type === schema.nodes.pending || isBlank(node);

const check = ({ ifHash, force }: DocGuard, { hashes, current }: { hashes: string[]; current: string }): void => {
  if (force === true) return;
  const ask = `If what is there now may go, send ifHash: ${JSON.stringify(hashes.length === 1 ? hashes[0] : hashes)}.`;
  if (ifHash === undefined) throw new Refused("guard_missing", { message: `Whole blocks need a guard. ${ask}`, current });
  if (!hashes.every((hash) => [ifHash].flat().includes(hash))) throw new Refused("guard_mismatch", { message: `It changed since you read it. ${ask}`, current });
};

/** The blocks with some ids, if an op may change them. */
export const guardedBlocks = (doc: Node, { ids, guard }: { ids: readonly string[]; guard: DocGuard }): Blocks => {
  const blocks = blocksOf(doc);
  const named = namedIn(blocks, ids);
  if (!named.every(isSpare)) check(guard, { hashes: named.map((block) => hashIn(blocks, block)), current: viewIn(blocks, wholes(blocks, named)) });
  return named;
};

/** Every block, if an op may change them all. */
export const guardedRoot = (doc: Node, guard: DocGuard): Block[] => {
  const blocks = blocksOf(doc);
  if (!blocks.every(isSpare)) check(guard, { hashes: [hashOf(doc.children)], current: viewIn(blocks, blocks) });
  return blocks;
};
