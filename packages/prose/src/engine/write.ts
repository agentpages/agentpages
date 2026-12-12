import { diffArrays } from "diff";
import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { setAttrs, sizeOf, startOf } from "../model/flat.js";
import { hunksBetween } from "../model/letters.js";
import { idOf } from "../model/places.js";
import { readingOf, type Token, tokensOf } from "../model/tokens.js";
import { hunksWritten, inserted } from "../model/writes.js";
import { allWritten, AT_ONCE, deleted, type TextWrite } from "../model/writing.js";
import { lookOf, textOf } from "./fold.js";

/** Blocks are the same when they have one id. One of another type is another marker to Yjs. */
const isOne = (one: Node, other: Node): boolean => one.type.name === other.type.name && idOf(one) === idOf(other);

const wordsOf = (tokens: readonly Token[]): string[] => tokens.flatMap((token) => ("letter" in token ? [readingOf(token.letter)] : []));

/** What makes a block that begins at a place of the text another one: of its letters and atoms, all that both have stay. */
const blockWritten = (text: Y.Text, [at, before, after]: [number, Node, Node]): TextWrite[] => {
  const [was, now] = [tokensOf([before]), tokensOf([after])];
  return before.eq(after) ? [] : hunksWritten(text, { at, was, now, hunks: hunksBetween(wordsOf(was), wordsOf(now)) });
};

/** What makes blocks that begin at a place of the text others of the same ids. */
const keptWritten = (text: Y.Text, [start, was, now]: [number, readonly Node[], readonly Node[]]): TextWrite[][] => {
  let at = start;
  return now.map((block, offset) => {
    const place = at;
    at += sizeOf(block);
    return was.slice(offset, offset + 1).flatMap((before) => blockWritten(text, [place, before, block]));
  });
};

/** Writes what is different in a document into Yjs, so that whatever is the same merges with what others do. */
export const written = (yjs: Y.Doc, [was, now]: [Node, Node]): void => {
  setAttrs(lookOf(yjs), [was, now]);
  const text = textOf(yjs);
  const next = { at: 0, was: 0, now: 0 };
  const writes = diffArrays([...was.children], [...now.children], { comparator: isOne }).map(({ count, added, removed }) => {
    const { at } = next;
    const gone = added ? [] : was.children.slice(next.was, next.was + count);
    const come = removed ? [] : now.children.slice(next.now, next.now + count);
    Object.assign(next, { at: at + startOf(come), was: next.was + gone.length, now: next.now + come.length });
    if (added) return inserted(text, [at, tokensOf(come)]);
    return removed ? deleted(text, [at, startOf(gone)]) : keptWritten(text, [at, gone, come]).flat();
  });
  allWritten(yjs, [writes.flat(), AT_ONCE]);
};
