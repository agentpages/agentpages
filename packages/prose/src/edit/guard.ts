import type { DocGuard } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { hashIn, hashOf } from "../model/hash.js";
import { type Block, blocksOf, endOf, isBlank, wholes } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import { schema } from "../model/schema.js";
import type { Hit } from "../read/find.js";
import { viewIn } from "../read/lines.js";
import { type Blocks, hitOf, namedIn, type Words } from "./target.js";

/** Whether nobody's words are in a block. */
const isSpare = ({ node }: Block): boolean => node.type === schema.nodes.pending || isBlank(node);

const check = ({ ifHash, force }: DocGuard, { hashes, current }: { hashes: string[]; current: string }): void => {
  if (force === true) return;
  const key = `send ifHash: ${JSON.stringify(hashes.length === 1 ? hashes[0] : hashes)}`;
  if (ifHash === undefined) throw new Refused("guard_missing", { message: `This takes whole blocks away, and current has what they say. If all of that may go, ${key}.`, current });
  if (!hashes.every((hash) => [ifHash].flat().includes(hash))) throw new Refused("guard_mismatch", { message: `This changed, by somebody or by an edit of yours, since the read your ifHash is from, and current has what it says now. If your change still fits that, ${key}. If not, change your content first.`, current });
};

/** Whether quoted words are all that their block holds. */
export const isAllOf = ({ block, from, to }: Hit): boolean => from === block.pos + 1 && to === endOf(block) - 1;

/** The one place a quote is at, if an op may change it: words that are all their block holds need the guard of the block. */
export const guardedHit = (doc: Node, { target, guard }: { target: Words; guard: DocGuard }): Hit => {
  const blocks = blocksOf(doc);
  const hit = hitOf(blocks, target);
  if (isAllOf(hit)) check(guard, { hashes: [hashIn(blocks, hit.block)], current: viewIn(blocks, wholes(blocks, [hit.block])) });
  return hit;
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
