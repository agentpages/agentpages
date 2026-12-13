import type { Fragment, Node } from "prosemirror-model";
import type { StepMap } from "prosemirror-transform";
import type * as Y from "yjs";
import { startOf } from "./flat.js";
import { type Hunk, trimmed } from "./letters.js";
import { isSame, sizeOf, type Token, tokensOf } from "./tokens.js";
import { allWritten, hunksWritten, type Writing } from "./writes.js";

/** Where two contents differ: where that begins in both, and where it ends in each. */
export interface Difference {
  start: number;
  was: number;
  now: number;
}

/** What differs between two contents, or null when they are the same. */
export const differenceOf = (was: Fragment, now: Fragment): Difference | null => {
  const end = was.findDiffEnd(now);
  if (end === null) return null;
  const start = Number(was.findDiffStart(now));
  const overlap = Math.max(0, start - Math.min(end.a, end.b));
  return { start, was: end.a + overlap, now: end.b + overlap };
};

/** A step: the document before it and after it, and which positions it replaced. */
export interface Stepped {
  was: Node;
  now: Node;
  map: StepMap;
}

/** What each range that a step replaced makes differ. */
const replacedIn = (map: StepMap): Difference[] => {
  const ranges: Difference[] = [];
  map.forEach((...[start, was, _from, now]) => {
    ranges.push({ start, was, now });
  });
  return ranges;
};

/** A token, and the position of its place in the document: of a letter in its block, and of a marker after them. */
type Placed = [pos: number, token: Token];

/** The tokens of blocks in a row, the first of them at a position. */
const placedIn = (nodes: readonly Node[], start: number): Placed[] => {
  let end = start;
  return nodes.flatMap((node) => {
    let next = end + 1;
    end += node.nodeSize;
    return tokensOf([node]).map((token): Placed => {
      const pos = next;
      next += sizeOf(token);
      return [pos, token];
    });
  });
};

/** Which tokens a step left alone, each by its index before and after. One that letters after it became part of is another. */
const keptOf = (map: StepMap, [was, now]: [readonly Placed[], readonly Placed[]]): [number, number][] => {
  const places = new Map(now.map(([pos, token], index) => [pos, { token, index }]));
  return was.flatMap(([pos, token], at): [number, number][] => {
    const { deletedAfter, pos: moved } = map.mapResult(pos);
    const there = deletedAfter ? undefined : places.get(moved);
    return there !== undefined && isSame(token, there.token) ? [[at, there.index]] : [];
  });
};

/** What goes and comes between the tokens that stay. */
const hunksAround = (kept: readonly [number, number][], [was, now]: [readonly Token[], readonly Token[]]): Hunk[] => {
  let next = { was: 0, now: 0 };
  return [...kept, [was.length, now.length] as const].flatMap(([wasAt, nowAt]) => {
    const hunk = { ...next, gone: wasAt - next.was, come: nowAt - next.now };
    next = { was: wasAt + 1, now: nowAt + 1 };
    return hunk.gone + hunk.come === 0 ? [] : [hunk];
  });
};

/** The smallest difference that holds two. */
const around = (one: Difference, other: Difference): Difference => ({ start: Math.min(one.start, other.start), was: Math.max(one.was, other.was), now: Math.max(one.now, other.now) });

/**
 * Writes into the text what a step changed. Whatever the step left where it was stays what it was to Yjs, and of what
 * it replaced so does all that its replacement starts or ends with.
 */
export const stepWritten = (text: Y.Text, [{ was, now, map }, writing]: [Stepped, Writing]): void => {
  const difference = differenceOf(was.content, now.content);
  if (difference === null) return;
  const range = replacedIn(map).reduce(around, difference);
  const first = was.resolve(range.start).index(0);
  const placesTo = (doc: Node, end: number): Placed[] => placedIn(doc.children.slice(first, doc.resolve(end).index(0) + 1), was.resolve(0).posAtIndex(first));
  const placed: [Placed[], Placed[]] = [placesTo(was, range.was), placesTo(now, range.now)];
  const tokens: [Token[], Token[]] = [placed[0].map(([, token]) => token), placed[1].map(([, token]) => token)];
  const hunks = hunksAround(keptOf(map, placed), tokens).map(trimmed(tokens, isSame));
  allWritten(text, [hunksWritten(text, { at: startOf(was.children.slice(0, first)), was: tokens[0], now: tokens[1], hunks }), writing]);
};
