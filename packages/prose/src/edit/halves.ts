import type { DocOp } from "@agentpages/protocol";
import { Fragment, type Node } from "prosemirror-model";
import { type Block, blocksOf, endOf, idOf, isKind, lettersOf, withAttrs } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import type { OpChange, Splice } from "./change.js";
import { areTogether, rangeOf } from "./identity.js";
import { type Blocks, hitOf, namedIn } from "./target.js";

type Split = Extract<DocOp, { op: "split" }>;

type Join = Extract<DocOp, { op: "join" }>;

/** Splits a block after some words, at the spaces there. The first half stays the block it was. */
export const split = (doc: Node, { target }: Split): OpChange => {
  const { block, to } = hitOf(blocksOf(doc), target);
  const { node, pos } = block;
  const [before, after] = [node.textContent.slice(0, to - pos - 1), node.textContent.slice(to - pos - 1)];
  if (after.trim() === "") throw new Refused("wrong_target", { message: `Nothing comes after those words in block ${idOf(node)}. Quote the words before the place to split at.` });
  const halves = [node.copy(), withAttrs(node.copy(), { id: null, checked: false, start: null })];
  const gap = { from: pos + 1 + before.trimEnd().length, to: endOf(block) - 1 - after.trimStart().length };
  return { reach: [{ from: pos, to: endOf(block) }], splices: [{ ...gap, content: Fragment.from(halves) }], notices: [] };
};

/** Where each of some blocks but the first begins, and what goes between its words and those before it. */
const seamsIn = ([first, ...more]: Blocks): Splice[] => {
  let [last, text]: [Block, string] = [first, first.node.textContent];
  return more.map((block): Splice => {
    const words = block.node.textContent;
    const space = /\S$/u.test(text) && /^\S/u.test(words) ? " " : "";
    const seam = { from: endOf(last) - 1, to: block.pos + 1, content: Fragment.from(lettersOf(isKind(first.node, "code") ? "\n" : space, [])) };
    [last, text] = [block, text + words];
    return seam;
  });
};

/** Makes blocks one, which is the first of them. */
export const joined = (doc: Node, { target }: Join): OpChange => {
  const named = namedIn(blocksOf(doc), target.blocks);
  if (named.length === 1 || !named.every(({ node }) => node.isTextblock)) {
    throw new Refused("wrong_target", { message: "Only blocks of text can be joined, two or more." });
  }
  if (!areTogether(named)) throw new Refused("blocks_apart", { message: "These blocks do not follow each other. Move them together first." });
  return { reach: [rangeOf(named)], splices: seamsIn(named), notices: [] };
};
