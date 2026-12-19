import { canDecide, complete, decisionWritten, isTyping, stepsWritten, type TooLarge, tooLargeOf } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import type { PluginKey, Transaction } from "prosemirror-state";
import { Transform } from "prosemirror-transform";
import type * as Y from "yjs";
import { REVIEW } from "../review/state.js";

/** What says of a transaction that the editor completes with it what the person did. */
export const COMPLETING = "completing";

/** What is too large to be written: a row of a table, a block that moves, or a decision on suggestions. */
type Stopped = TooLarge | "decision";

/** The text that a person writes into, and the most bytes that one change of it takes. */
export interface Bound {
  text: Y.Text;
  most: number;
  /** Is told when a change is stopped, for a part of it that cannot be parted is larger than that. */
  stopped: (what: Stopped) => void;
}

const isDecision = (transaction: Transaction): boolean => transaction.getMeta(REVIEW) !== undefined;

/** What the editor adds to a change that left a document, under other names: every name is as long. */
const addedTo = (doc: Node): Transform => {
  const edit = new Transform(doc);
  complete(edit, Math.random);
  return edit;
};

/** What a change of the person is when it cannot be written, or none when it can. What the editor adds to one is written with it. */
const tooLargeIn = ({ text, most }: Bound, transaction: Transaction): Stopped | undefined => {
  const all = (): [Transform[], number] => [[transaction, addedTo(transaction.doc)], most];
  if (isDecision(transaction)) return canDecide(text, all()) ? undefined : "decision";
  return transaction.getMeta(COMPLETING) === true || isTyping(transaction) ? undefined : tooLargeOf(text, all());
};

/** Whether a change of the person can be written, and says so when it cannot. */
export const isWritable = (bound: Bound, transaction: Transaction): boolean => {
  const what = tooLargeIn(bound, transaction);
  if (what !== undefined) bound.stopped(what);
  return what === undefined;
};

/** Writes into the text what the person did. Returns whether more went from the text than from the editor. */
export const written = (origin: PluginKey<boolean>, { text, most, transactions }: Bound & { transactions: readonly Transaction[] }): boolean => {
  const own = transactions.filter((transaction) => transaction.docChanged && transaction.getMeta(origin) === undefined);
  if (own.length === 0) return false;
  return own.some(isDecision) ? decisionWritten(text, [own, { origin }]) : stepsWritten(text, [own, { origin, most }]);
};
