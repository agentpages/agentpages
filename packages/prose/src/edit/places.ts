import type { DocNames, DocOp, DocQuote, DocTarget } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { blocksOf } from "../model/places.js";
import { named } from "../markdown/naming.js";
import { type ProseRefusal, Refused } from "../model/refusal.js";
import { hitsOf } from "./target.js";

/** An op, and the op of the edit it comes from. */
export interface Placed {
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

const placesOf = (doc: Node, { op, from }: Placed): Placed[] => {
  const target = targetOf(op);
  if (!isEvery(target)) return [{ op, from }];
  if (target.nth !== undefined) throw new Refused("wrong_target", { message: `Op ${String(from)} has both nth and all. Send one of them.` });
  const count = hitsOf(blocksOf(doc), target).length;
  if (count < 2) return [{ op: aimed(op, target), from }];
  return Array.from({ length: count }, (_, at) => ({ op: aimed(op, { ...target, nth: at + 1 }), from }));
};

/** The ops of an edit, with an op for each place where the words of a quote with `all` are. */
export const everyPlace = (doc: Node, ops: readonly DocOp[]): Placed[] => ops.flatMap((op, from) => placesOf(doc, { op, from }));

/** A refusal in the words of the names now, and of the op of the edit as it was sent. */
export const sentRefusal = (refusal: ProseRefusal, { placed, names }: { placed: readonly Placed[]; names: DocNames }): { refusal: ProseRefusal } => {
  const { message, current, opIndex } = refusal;
  const from = opIndex === undefined ? {} : { opIndex: placed[opIndex]?.from ?? opIndex };
  return { refusal: { ...refusal, ...from, message: named(message, names), ...(current === undefined ? {} : { current: named(current, names) }) } };
};
