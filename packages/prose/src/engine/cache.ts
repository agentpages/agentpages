import type { LiveChange, LiveDocument } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { documentIn, unwritten } from "./fold.js";

/** A document folded from so many parts, the last of them this one. */
interface Folded {
  session: string;
  count: number;
  /** None of a document that nobody wrote in yet. */
  last: Uint8Array | undefined;
  yjs: Y.Doc;
}

/** How many documents stay folded: a document of a year of heavy editing folds into some tens of megabytes. */
const MOST = 8;

const folds = new Map<string, Folded>();

/**
 * Whether the fold of a session holds the parts of a document, or the start of them. The parts of a revision never
 * change, and no update of a session is ever saved twice, since the second would bring nothing new: so the same last
 * part at the same place is the same revision, in any process. No update is the start of another.
 */
const isStartOf = ({ parts }: LiveDocument, { count, last }: Folded): boolean => last !== undefined && last.every((byte, at) => byte === parts[count - 1]?.[at]);

/** The fold with the parts of the document that came after it. */
const caughtUp = ({ parts }: LiveDocument, fold: Folded): Folded =>
  fold.yjs.transact(() =>
    parts.slice(fold.count).reduce(({ session, count, yjs }, last) => {
      Y.applyUpdate(yjs, last);
      return { session, count: count + 1, last, yjs };
    }, fold),
  );

const foldOf = (document: LiveDocument): Folded => {
  const { session } = document;
  const cached = folds.get(session);
  folds.delete(session);
  const isCached = cached !== undefined && isStartOf(document, cached);
  return caughtUp(document, isCached ? cached : { session, count: 0, last: undefined, yjs: unwritten() });
};

const keep = (fold: Folded): void => {
  folds.set(fold.session, fold);
  for (const older of [...folds.keys()].slice(0, -MOST)) folds.delete(older);
};

/** A document as Yjs holds it, to read and not change. */
export const peeked = (document: LiveDocument): Y.Doc => {
  const fold = foldOf(document);
  keep(fold);
  return fold.yjs;
};

/** The whole of a document as one update. */
export const stateOf = (document: LiveDocument): Uint8Array => Y.encodeStateAsUpdate(peeked(document));

/** What a document reads as. */
export const readIn = (document: LiveDocument): Node => documentIn(peeked(document));

/** What a change made of a folded document: nothing as null, a change, or undefined when the document is spoiled, which is no longer one of the parts. */
export type Made = LiveChange | null | undefined;

/**
 * Changes a document as Yjs holds it, and keeps what that makes of it for the next call: the parts with the change's
 * update after them. A document that a change spoiled is folded anew next time.
 */
export const changing = <T>(document: LiveDocument, change: (yjs: Y.Doc) => [Made, T]): T => {
  const fold = foldOf(document);
  const [made, value] = change(fold.yjs);
  if (made === null) keep(fold);
  else if (made !== undefined) keep({ ...fold, count: fold.count + 1, last: made.update });
  return value;
};
