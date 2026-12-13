import type { DocOp } from "@agentpages/protocol";
import { Fragment, type Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import { least } from "../model/numbers.js";
import { type Block, blocksOf, deeperBy, depthOf, endOf, wholes } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import type { OpChange, Splice } from "./change.js";
import { areTogether, deeper, rangeOf } from "./identity.js";
import { anchorOf, type BlockSpot, contentAt, spotOf } from "./spots.js";
import { namedIn } from "./target.js";

type Move = Extract<DocOp, { op: "move" }>;

/** Whether blocks are where they go, whatever their depth. */
const areThere = (blocks: readonly Block[], { pos }: BlockSpot): boolean => {
  const { from, to } = rangeOf(blocks);
  return areTogether(blocks) && (pos === from || pos === to);
};

const deepened =
  (blocks: readonly Block[], by: number) =>
  (edit: Transform): void => {
    for (const { node, pos } of blocks) edit.setNodeAttribute(pos, "depth", deeperBy(depthOf(node), by));
  };

/** Puts blocks somewhere else, as deep as the spot is, with their ids and what they hold. */
export const moved = (doc: Node, op: Move): OpChange => {
  const blocks = blocksOf(doc);
  const was = wholes(blocks, namedIn(blocks, op.target.blocks));
  const beside = anchorOf(blocks, op)?.block;
  if (was.some((block) => block.pos === beside?.pos)) throw new Refused("wrong_target", { message: "Blocks cannot go beside or in themselves. Name another block in `at`." });
  const spot = spotOf(doc, op);
  const nodes = contentAt(spot, was.map(({ node }) => node));
  const by = spot.depth - least(nodes.map(depthOf));
  const gone = was.map((block): Splice => ({ from: block.pos, to: endOf(block), content: Fragment.empty }));
  if (areThere(was, spot)) return { reach: gone, splices: [], notices: [], restyle: deepened(was, by) };
  const come = { from: spot.pos, to: spot.pos, content: Fragment.from(deeper(nodes, by)) };
  return { reach: gone, splices: [come, ...gone], notices: [] };
};
