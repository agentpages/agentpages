import type { DocContent, DocOp } from "@agentpages/protocol";
import { Fragment, type Node } from "prosemirror-model";
import { blocksOf, depthOf, isFootnote, isItem, wholes, withAttrs } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import { type OpChange, changeOf, partsOf, withNotes } from "./change.js";
import { areWords, blocksFrom } from "./content.js";
import { guardedBlocks, guardedRoot } from "./guard.js";
import { deeper, rangeOf, succeeding } from "./identity.js";
import { type Blocks, hitOf } from "./target.js";
import { innerOf, rewording, wordsReplaced } from "./words.js";

type Replace = Extract<DocOp, { op: "replace" }>;

/** An item stays one when what replaces it is only words. */
const inKind = ([first, ...more]: Blocks, nodes: readonly Node[]): Node[] =>
  more.length === 0 && (isItem(first.node) || isFootnote(first.node)) && areWords(nodes)
    ? nodes.map((node) => withAttrs(node, { ...first.node.attrs, depth: 0 }))
    : [...nodes];

const rewritten = (doc: Node, { named, content }: { named: Blocks; content: DocContent }): OpChange => {
  const was = wholes(blocksOf(doc), named);
  const { from, to } = rangeOf(was);
  if (was.reduce((size, { node }) => size + node.nodeSize, from) !== to) {
    throw new Refused("blocks_apart", { message: "These blocks do not follow each other. Replace each with an op of its own." });
  }
  const { blocks, notices } = blocksFrom(content);
  const { text, notes } = partsOf({ blocks });
  return withNotes(changeOf(succeeding(was, deeper(inKind(named, text), depthOf(named[0].node))), notices), { doc, notes });
};

const blocksReplaced = (doc: Node, { named, content }: { named: Blocks; content: DocContent }): OpChange => {
  const [first, ...more] = named;
  if ("markdown" in content || more.length > 0 || !first.node.isTextblock) return rewritten(doc, { named, content });
  return rewording(doc, { block: first, ...innerOf(first), text: content.text });
};

const rootReplaced = (doc: Node, { content, ...guard }: Replace): OpChange => {
  const was = guardedRoot(doc, guard);
  const { blocks, notices } = blocksFrom(content);
  return changeOf(was.length === 0 ? { from: 0, to: 0, content: Fragment.from(blocks) } : succeeding(was, blocks), notices);
};

/** What a replace does. */
export const replaced = (doc: Node, op: Replace): OpChange => {
  const { target, content } = op;
  if ("find" in target) return wordsReplaced(doc, { hit: hitOf(blocksOf(doc), target), content });
  return "root" in target ? rootReplaced(doc, op) : blocksReplaced(doc, { named: guardedBlocks(doc, { ids: target.blocks, guard: op }), content });
};
