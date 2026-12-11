import type { DocOp } from "@agentpages/protocol";
import { Fragment, type Node } from "prosemirror-model";
import { blocksOf, endOf, idOf, isKind, lettersOf, withAttrs } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import { changeOf, type OpChange } from "./change.js";
import { rangeOf } from "./identity.js";
import { hitOf, namedIn } from "./target.js";

type Split = Extract<DocOp, { op: "split" }>;

type Join = Extract<DocOp, { op: "join" }>;

/** Splits a block after some words. The first half stays the block it was. */
export const split = (doc: Node, { target }: Split): OpChange => {
  const { block, to } = hitOf(blocksOf(doc), target);
  const { node, pos } = block;
  const [before, after] = [node.textContent.slice(0, to - pos - 1), node.textContent.slice(to - pos - 1)];
  if (after.trim() === "") throw new Refused("wrong_target", { message: `Nothing comes after those words in block ${idOf(node)}. Quote the words before the place to split at.` });
  const first = node.cut(0, before.trimEnd().length);
  const second = withAttrs(node.cut(node.content.size - after.trimStart().length), { id: null, checked: false, start: null });
  return changeOf({ from: pos, to: endOf(block), content: Fragment.from([first, second]) }, []);
};

const betweenWords = (one: Node, other: Node): Node[] => {
  if (isKind(one, "code")) return lettersOf("\n", []);
  return /\S$/u.test(one.textContent) && /^\S/u.test(other.textContent) ? lettersOf(" ", []) : [];
};

/** Makes blocks one, which is the first of them. */
export const joined = (doc: Node, { target }: Join): OpChange => {
  const blocks = blocksOf(doc);
  const named = namedIn(blocks, target.blocks);
  if (named.length === 1 || !named.every(({ node }) => node.isTextblock)) {
    throw new Refused("wrong_target", { message: "Only blocks of text can be joined, two or more." });
  }
  const { from, to } = rangeOf(named);
  if (named.reduce((at, { node }) => at + node.nodeSize, from) !== to) {
    throw new Refused("blocks_apart", { message: "These blocks do not follow each other. Move them together first." });
  }
  const one = named.map(({ node }) => node).reduce((whole, node) => whole.copy(Fragment.from([...whole.children, ...betweenWords(whole, node), ...node.children])));
  return changeOf({ from, to, content: Fragment.from(one) }, []);
};
