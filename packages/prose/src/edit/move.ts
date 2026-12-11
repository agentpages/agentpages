import type { DocOp } from "@agentpages/protocol";
import { Fragment, type Node } from "prosemirror-model";
import { blocksOf, depthOf, endOf, wholes } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import type { OpChange, Splice } from "./change.js";
import { deeper } from "./identity.js";
import { anchorOf, spotOf } from "./spots.js";
import { fitting } from "./tables/content.js";
import { namedIn } from "./target.js";

type Move = Extract<DocOp, { op: "move" }>;

/** Puts blocks somewhere else, as deep as the spot is, with their ids and what they hold. */
export const moved = (doc: Node, op: Move): OpChange => {
  const blocks = blocksOf(doc);
  const was = wholes(blocks, namedIn(blocks, op.target.blocks));
  const beside = anchorOf(blocks, op)?.block;
  if (was.some((block) => block.pos === beside?.pos)) throw new Refused("wrong_target", { message: "Blocks cannot go beside or in themselves. Name another block in `at`." });
  const { pos, depth, isInCell } = spotOf(doc, op);
  const nodes = was.map(({ node }) => node);
  if (isInCell) fitting(nodes);
  const gone = was.map((block): Splice => ({ from: block.pos, to: endOf(block), content: Fragment.empty }));
  const come = { from: pos, to: pos, content: Fragment.from(deeper(nodes, depth - Math.min(...nodes.map(depthOf)))) };
  return { reach: gone, splices: [come, ...gone], notices: [] };
};
