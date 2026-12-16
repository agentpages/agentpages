import type { DocNames, DocOp, DocQuote, DocTarget } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { type Block, blocksOf } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import { findLabelled, type Hit } from "../read/find.js";
import { amongOf, hitAmong, hitsOf } from "./target.js";

type QuotedOp = (Extract<DocOp, { at: DocTarget }> & { at: DocQuote }) | (Exclude<DocOp, { at: DocTarget } | { op: "join" }> & { target: DocQuote });

const isEvery = (target: DocTarget): target is DocQuote & { all: true } => "all" in target;

const isQuoted = (op: DocOp): op is QuotedOp => "find" in ("at" in op ? op.at : op.target);

const aimed = (op: QuotedOp, target: DocQuote & { all?: true }): DocOp => {
  const { all: _all, ...quote } = target;
  return "at" in op ? { ...op, at: quote } : { ...op, target: quote };
};

const lettersQuote = (blocks: readonly Block[], { hit, target }: { hit: Hit; target: DocQuote }): DocQuote => {
  const { block, from, to } = hit;
  const words = { ...target, find: block.node.textContent.slice(from - block.pos - 1, to - block.pos - 1) };
  return { ...words, nth: hitsOf(blocks, words).findIndex((each) => each.from === from) + 1 };
};

const labelledPlaces = (blocks: readonly Block[], { op, target, names }: { op: QuotedOp; target: DocQuote; names: DocNames }): DocOp[] => {
  const hits = findLabelled(amongOf(blocks, target), { quote: target.find, names });
  if (hits.length === 0) return [op];
  const meant = isEvery(target) ? hits : [hitAmong(blocks, { words: target, hits })];
  return meant.map((hit) => aimed(op, lettersQuote(blocks, { hit, target })));
};

export const everyPlace = (doc: Node, { op, names }: { op: DocOp; names: DocNames }): DocOp[] => {
  if (!isQuoted(op)) return [op];
  const target = "at" in op ? op.at : op.target;
  if (isEvery(target) && target.nth !== undefined) throw new Refused("wrong_target", { message: "Send nth for one place, or all for every place, not both." });
  const blocks = blocksOf(doc);
  const count = hitsOf(blocks, target).length;
  if (count === 0) return labelledPlaces(blocks, { op, target, names });
  if (!isEvery(target)) return [op];
  return Array.from({ length: count }, (_, at) => aimed(op, { ...target, nth: at + 1 }));
};
