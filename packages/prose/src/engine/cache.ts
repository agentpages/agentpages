import type { LiveChange, LiveDocument } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { blockIn } from "./blocks.js";
import { blockAround, documentIn, folded, fragmentOf } from "./fold.js";

/** A document folded from so many parts, the last of them this one, and what each block reads as once it was read. */
interface Folded {
  session: string;
  count: number;
  last: Uint8Array;
  yjs: Y.Doc;
  blocks: WeakMap<Y.XmlElement, Node>;
}

/** How many documents stay folded: a document of a year of heavy editing folds into some tens of megabytes. */
const MOST = 8;

const folds = new Map<string, Folded>();

/** What each block reads as, which a block forgets when anything in it, or in a row or a cell of it, changes. */
const forgetting = (yjs: Y.Doc): WeakMap<Y.XmlElement, Node> => {
  const blocks = new WeakMap<Y.XmlElement, Node>();
  const fragment = fragmentOf(yjs);
  fragment.observeDeep((events) => {
    for (const { target } of events) {
      const block = blockAround(fragment, target);
      if (block !== undefined) blocks.delete(block);
    }
  });
  return blocks;
};

const isSame = (one: Uint8Array, other: Uint8Array | undefined): boolean =>
  other !== undefined && one.length === other.length && one.every((byte, at) => byte === other[at]);

/**
 * Whether a fold holds the parts of a document, or the start of them. The parts of a revision never change, and no
 * update of a session is ever saved twice, since the second would bring nothing new: so the same last part at the same
 * place is the same revision, in any process.
 */
const isStartOf = ({ session, parts }: LiveDocument, fold: Folded): boolean =>
  fold.session === session && fold.count <= parts.length && isSame(fold.last, parts[fold.count - 1]);

const caughtUp = ({ parts }: LiveDocument, fold: Folded): Folded => {
  const later = parts.slice(fold.count);
  for (const part of later) Y.applyUpdate(fold.yjs, part);
  return later.length === 0 ? fold : { ...fold, count: parts.length, last: parts.at(-1) ?? fold.last };
};

const foldOf = (document: LiveDocument): Folded => {
  const cached = folds.get(document.session);
  folds.delete(document.session);
  if (cached !== undefined && isStartOf(document, cached)) return caughtUp(document, cached);
  const { session, parts } = document;
  const yjs = folded(parts);
  return { session, count: parts.length, last: parts.at(-1) ?? new Uint8Array(), yjs, blocks: forgetting(yjs) };
};

const keep = (fold: Folded): void => {
  folds.set(fold.session, fold);
  const [oldest] = folds.keys();
  if (folds.size > MOST && oldest !== undefined) folds.delete(oldest);
};

/** A document as Yjs holds it, to read and not change. */
const peeked = (document: LiveDocument): Y.Doc => {
  const fold = foldOf(document);
  keep(fold);
  return fold.yjs;
};

/** What a document holds, as one update. */
export const stateOf = (document: LiveDocument): Uint8Array => Y.encodeStateAsUpdate(peeked(document));

/** What a document reads as. */
export const readIn = (document: LiveDocument): Node => {
  const fold = foldOf(document);
  keep(fold);
  return documentIn(fold.yjs, (element) => {
    const read = fold.blocks.get(element) ?? blockIn(element);
    fold.blocks.set(element, read);
    return read;
  });
};

/** What a change made of a folded document: nothing, a change, or a document that is no longer one of the parts. */
export type Made = LiveChange | null | "spoiled";

/**
 * Changes a document as Yjs holds it, and keeps what that makes of it for the next call: the parts with the change's
 * update after them. A document that a change spoiled is folded anew next time.
 */
export const changing = <T>(document: LiveDocument, change: (yjs: Y.Doc) => [Made, T]): T => {
  const fold = foldOf(document);
  const [made, value] = change(fold.yjs);
  if (made === null) keep(fold);
  else if (made !== "spoiled") keep({ ...fold, count: fold.count + 1, last: made.update });
  return value;
};
