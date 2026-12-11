import type { DocOp } from "@agentpages/protocol";
import { Fragment, type Node } from "prosemirror-model";
import { type Block, blocksOf, endOf, wholes } from "../model/places.js";
import type { Hit } from "../read/find.js";
import { type OpChange, changeOf, type LetterRange, type Splice } from "./change.js";
import { guardedBlocks, guardedRoot } from "./guard.js";
import { hitOf } from "./target.js";

type Delete = Extract<DocOp, { op: "delete" }>;

const STARTS_CLOSE = /^(?:$|[.,;:!?)])/u;

/** The words, and one of the spaces that would be left where they were. */
const withSpace = ({ block, from, to }: Hit): LetterRange => {
  const { textContent } = block.node;
  const before = textContent.slice(0, from - block.pos - 1);
  const after = textContent.slice(to - block.pos - 1);
  if (after.startsWith(" ") && (before === "" || before.endsWith(" "))) return { from, to: to + 1 };
  return STARTS_CLOSE.test(after) && before.endsWith(" ") ? { from: from - 1, to } : { from, to };
};

const wordsRemoved = (hit: Hit): OpChange => {
  const { block, from, to } = hit;
  const isAll = from === block.pos + 1 && to === endOf(block) - 1 && block.cell === undefined;
  return changeOf({ ...(isAll ? { from: block.pos, to: endOf(block) } : withSpace(hit)), content: Fragment.empty }, []);
};

const blocksRemoved = (doc: Node, named: readonly Block[]): OpChange => {
  const splices = wholes(blocksOf(doc), named).map((block): Splice => ({ from: block.pos, to: endOf(block), content: Fragment.empty }));
  return { reach: splices, splices, notices: [] };
};

/** What a delete does. */
export const removed = (doc: Node, op: Delete): OpChange => {
  if ("find" in op.target) return wordsRemoved(hitOf(blocksOf(doc), op.target));
  return blocksRemoved(doc, "root" in op.target ? guardedRoot(doc, op) : guardedBlocks(doc, { ids: op.target.blocks, guard: op }));
};
