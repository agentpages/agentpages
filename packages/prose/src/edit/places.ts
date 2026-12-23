import type { DocNames, DocQuote, DocTarget } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { type Block, blocksOf } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import { findLabelled, type Hit } from "../read/find.js";
import type { PlainOp } from "./plain.js";
import { amongOf, hitAmong, hitsOf } from "./target.js";

type QuotedOp = (Extract<PlainOp, { at: DocTarget }> & { at: DocQuote }) | (Exclude<PlainOp, { at: DocTarget } | { op: "join" }> & { target: DocQuote });

const isEvery = (target: DocTarget): target is DocQuote & { all: true } => "all" in target;

const isQuoted = (op: PlainOp): op is QuotedOp => "find" in ("at" in op ? op.at : op.target);

/** The op, aimed at one place of its quote: the `nth`, or the only one. */
const aimed = (op: QuotedOp, target: DocQuote & { all?: true }): PlainOp => {
  const { all: _all, ...quote } = target;
  return "at" in op ? { ...op, at: quote } : { ...op, target: quote };
};

const lettersQuote = (blocks: readonly Block[], { hit, target }: { hit: Hit; target: DocQuote }): DocQuote => {
  const { block, from, to } = hit;
  const words = { ...target, find: block.node.textContent.slice(from - block.pos - 1, to - block.pos - 1) };
  return { ...words, nth: hitsOf(blocks, words).findIndex((each) => each.from === from) + 1 };
};

/** The op aimed at the letters of each chip its quote names by label, or as it is when it names none. */
const labelledPlaces = (blocks: readonly Block[], { op, target, names }: { op: QuotedOp; target: DocQuote; names: DocNames }): PlainOp[] => {
  const hits = findLabelled(amongOf(blocks, target), { quote: target.find, names });
  if (hits.length === 0) return [op];
  const meant = isEvery(target) ? hits : [hitAmong(blocks, { words: target, hits })];
  return meant.map((hit) => aimed(op, lettersQuote(blocks, { hit, target })));
};

/**
 * An op for each place where the words of a quote with `all` are. A quote found only once each chip reads as its label
 * is aimed at the letters it covers.
 */
export const everyPlace = (doc: Node, { op, names }: { op: PlainOp; names: DocNames }): PlainOp[] => {
  if (!isQuoted(op)) return [op];
  const target = "at" in op ? op.at : op.target;
  if (isEvery(target) && target.nth !== undefined) throw new Refused("wrong_target", { message: "Send nth for one place, or all for every place, not both." });
  const blocks = blocksOf(doc);
  const count = hitsOf(blocks, target).length;
  if (count === 0) return labelledPlaces(blocks, { op, target, names });
  if (!isEvery(target)) return [op];
  return Array.from({ length: count }, (_, at) => aimed(op, { ...target, nth: at + 1 }));
};
