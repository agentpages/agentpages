import type { Op } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { type Block, blocksOf } from "../model/blocks.js";
import { moved, type Place, treeOf } from "./tree.js";

/** Blocks by their id, a parent before its children. */
export type Blocks = ReadonlyMap<string, Block>;

/** A document as both sides last had it, and as each of them has it now. */
export interface Versions {
  was: Blocks;
  theirs: Blocks;
  mine: Blocks;
}

export const blocksIn = (doc: Node): Blocks => new Map(blocksOf(doc).map((block) => [block.id, block]));

const placeOf = ({ data: { parent, index } }: Block): Place => ({ parent, index });

/** A block with the place of another one. */
const at = ({ id, data }: Block, place: Block): Block => ({ id, data: { ...data, ...placeOf(place) } });

/** Whether a block says something else than it did. A new block does. */
const rewritten = (was: Block | undefined, now: Block): boolean =>
  was === undefined || JSON.stringify(at(was, now)) !== JSON.stringify(now);

/** What becomes of a block that only one side still has: what that side wrote in it outlives the deletion. */
const survivor = (was: Block | undefined, left: Block | undefined): Block | undefined =>
  left !== undefined && rewritten(was, left) ? left : undefined;

/** The text and the place of a block are merged each on their own. Of two changes to one of them, mine stays. */
const mergedBlock = ({ was, theirs, mine }: Versions, id: string): Block | undefined => {
  const [old, other, own] = [was.get(id), theirs.get(id), mine.get(id)];
  if (other === undefined || own === undefined) return survivor(old, other ?? own);
  return at(rewritten(old, own) ? own : other, moved(old, own) ? own : other);
};

/** The blocks of one document with the changes of both sides, as one tree. */
export const merge = (versions: Versions, maxTreeDepth: number): Block[] => {
  const ids = new Set([...versions.theirs.keys(), ...versions.mine.keys()]);
  const merged = new Map([...ids].flatMap((id) => [mergedBlock(versions, id) ?? []].flat().map((block) => [id, block] as const)));
  return treeOf(versions, { merged, maxTreeDepth });
};

/** Whether a merge keeps text of mine over what the other side did to the same block. */
export const overrules = ({ was, theirs, mine }: Versions): boolean =>
  [...mine.values()].some((own) => {
    const [old, other] = [was.get(own.id), theirs.get(own.id)];
    if (old === undefined || !rewritten(old, own)) return false;
    return other === undefined || (rewritten(old, other) && rewritten(other, own));
  });

/** The ids of the blocks the other side made, wrote in or moved. */
export const changedByOther = ({ was, theirs }: Versions): string[] =>
  [...theirs.values()].filter((now) => rewritten(was.get(now.id), now) || moved(was.get(now.id), now)).map(({ id }) => id);

/** Whether the other side has all of what `ops` do. */
export const hasLanded = ({ theirs }: Versions, ops: readonly Op[]): boolean =>
  ops.every((op) => JSON.stringify(theirs.get(op.id)?.data) === JSON.stringify(op.op === "put" ? op.data : undefined));

/**
 * Versions whose other side is what `ops` of mine made of it: what they put, and what they deleted along with it
 * (TREE-5), is no change of the other side's.
 */
export const afterLanding = ({ was, theirs, mine }: Versions, ops: readonly Op[]): Versions => {
  const landed = new Map([...was].filter(([id]) => theirs.has(id)));
  ops.flatMap(({ id }) => theirs.get(id) ?? []).forEach((block) => {
    landed.set(block.id, block);
  });
  return { was: landed, theirs, mine };
};
