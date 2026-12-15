import type { DocNames, DocOp, DocQuote, DocTarget } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { type Block, blocksOf } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import { findLabelled, type Hit } from "../read/find.js";
import { amongOf, hitAmong, hitsOf } from "./target.js";

const targetOf = (op: DocOp): DocTarget => ("at" in op ? op.at : op.target);

const isEvery = (target: DocTarget): target is DocQuote & { all: true } => "all" in target;

/** The op, aimed at one place of its quote: the `nth`, or the only one. */
const aimed = (op: DocOp, { find, within, nth }: DocQuote): DocOp => {
  const quote = { find, ...(within === undefined ? {} : { within }), ...(nth === undefined ? {} : { nth }) };
  if ("at" in op) return { ...op, at: quote };
  return op.op === "join" ? op : { ...op, target: quote };
};

/** The quote of the letters of a hit, with the `nth` that finds them. */
const lettersQuote = (blocks: readonly Block[], { hit, within }: { hit: Hit; within: DocQuote["within"] }): DocQuote => {
  const { block, from, to } = hit;
  const words = { find: block.node.textContent.slice(from - block.pos - 1, to - block.pos - 1), ...(within === undefined ? {} : { within }) };
  return { ...words, nth: hitsOf(blocks, words).findIndex((each) => each.from === from) + 1 };
};

/** The op aimed at the letters of each chip its quote names by label, or as it is when it names none. */
const labelledPlaces = (blocks: readonly Block[], { op, target, names }: { op: DocOp; target: DocQuote; names: DocNames }): DocOp[] => {
  const hits = findLabelled(amongOf(blocks, target), { quote: target.find, names });
  if (hits.length === 0) return [op];
  const meant = isEvery(target) ? hits : [hitAmong(blocks, { words: target, hits })];
  return meant.map((hit) => aimed(op, lettersQuote(blocks, { hit, within: target.within })));
};

/**
 * An op for each place where the words of a quote with `all` are. A quote found only once each chip reads as its label
 * is aimed at the letters it covers.
 */
export const everyPlace = (doc: Node, { op, names }: { op: DocOp; names: DocNames }): DocOp[] => {
  const target = targetOf(op);
  if (!("find" in target)) return [op];
  if (isEvery(target) && target.nth !== undefined) throw new Refused("wrong_target", { message: "Send nth for one place, or all for every place, not both." });
  const blocks = blocksOf(doc);
  const count = hitsOf(blocks, target).length;
  if (count === 0) return labelledPlaces(blocks, { op, target, names });
  if (!isEvery(target)) return [op];
  if (count < 2) return [aimed(op, target)];
  return Array.from({ length: count }, (_, at) => aimed(op, { ...target, nth: at + 1 }));
};
