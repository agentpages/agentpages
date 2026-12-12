import { diffArrays } from "diff";
import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { sizeOf, startOf } from "../model/flat.js";
import { hunksBetween, lettersIn } from "../model/letters.js";
import { idOf } from "../model/places.js";
import { tokensOf } from "../model/tokens.js";
import { allWritten, deleted, hunksWritten, inserted, type TextWrite } from "../model/writes.js";
import { textOf } from "./fold.js";

/** Blocks are the same when they have one id. One of another type is another marker to Yjs. */
const isOne = (one: Node, other: Node): boolean => one.type.name === other.type.name && idOf(one) === idOf(other);

/** What makes a block that begins at a place of the text another one: of its letters, all that both have stay. */
const blockWritten = (text: Y.Text, [at, was, now]: [number, Node, Node]): TextWrite[] =>
  was.eq(now) ? [] : hunksWritten(text, { at, was: tokensOf([was]), now: tokensOf([now]), hunks: hunksBetween(lettersIn(was.textContent), lettersIn(now.textContent)) });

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
  const text = textOf(yjs);
  const next = { at: 0, was: 0, now: 0 };
  const writes = diffArrays([...was.children], [...now.children], { comparator: isOne }).map(({ count, added, removed }) => {
    const { at } = next;
    const gone = added ? [] : was.children.slice(next.was, next.was + count);
    const come = removed ? [] : now.children.slice(next.now, next.now + count);
    Object.assign(next, { at: at + startOf(come), was: next.was + gone.length, now: next.now + come.length });
    if (added) return inserted(text, [at, tokensOf(come)]);
    return removed ? deleted(text, [at, tokensOf(gone)]) : keptWritten(text, [at, gone, come]).flat();
  });
  allWritten(text, [writes.flat(), { most: Infinity }]);
};
