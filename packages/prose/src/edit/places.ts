import type { DocNames, DocOp, DocQuote, DocTarget } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { type Block, blocksOf } from "../model/places.js";
import { named } from "../markdown/naming.js";
import { type ProseRefusal, Refused } from "../model/refusal.js";
import { findLabelled, type Hit } from "../read/find.js";
import { amongOf, hitAmong, hitsOf } from "./target.js";

/** An op, and the op of the edit it comes from. */
export interface Aimed {
  op: DocOp;
  from: number;
}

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
const labelledPlaces = (blocks: readonly Block[], { aim, target, names }: { aim: Aimed; target: DocQuote; names: DocNames }): Aimed[] => {
  const hits = findLabelled(amongOf(blocks, target), { quote: target.find, names });
  if (hits.length === 0) return [aim];
  const meant = isEvery(target) ? hits : [hitAmong(blocks, { words: target, hits })];
  return meant.map((hit) => ({ op: aimed(aim.op, lettersQuote(blocks, { hit, within: target.within })), from: aim.from }));
};

const placesOf = (doc: Node, { aim, names }: { aim: Aimed; names: DocNames }): Aimed[] => {
  const target = targetOf(aim.op);
  if (!("find" in target)) return [aim];
  if (isEvery(target) && target.nth !== undefined) throw new Refused("wrong_target", { message: `Op ${String(aim.from)} has both nth and all. Send one of them.` });
  const blocks = blocksOf(doc);
  const count = hitsOf(blocks, target).length;
  if (count === 0) return labelledPlaces(blocks, { aim, target, names });
  if (!isEvery(target)) return [aim];
  if (count < 2) return [{ op: aimed(aim.op, target), from: aim.from }];
  return Array.from({ length: count }, (_, at) => ({ op: aimed(aim.op, { ...target, nth: at + 1 }), from: aim.from }));
};

/**
 * The ops of an edit, with an op for each place where the words of a quote with `all` are. A quote found only once each
 * chip reads as its label is aimed at the letters it covers.
 */
export const everyPlace = (doc: Node, { ops, names }: { ops: readonly DocOp[]; names: DocNames }): Aimed[] =>
  ops.flatMap((op, from) => placesOf(doc, { aim: { op, from }, names }));

/** A refusal in the words of the names now, and of the op of the edit as it was sent. */
export const sentRefusal = (refusal: ProseRefusal, { placed, names }: { placed: readonly Aimed[]; names: DocNames }): { refusal: ProseRefusal } => {
  const { message, current, opIndex } = refusal;
  const from = opIndex === undefined ? {} : { opIndex: placed[opIndex]?.from ?? opIndex };
  return { refusal: { ...refusal, ...from, message: named(message, names), ...(current === undefined ? {} : { current: named(current, names) }) } };
};
