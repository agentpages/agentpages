import type { Fragment, Node } from "prosemirror-model";
import type { StepMap } from "prosemirror-transform";
import type * as Y from "yjs";
import { hasMarker, sizeOf, startOf } from "./flat.js";
import { type Hunk, trimmed } from "./letters.js";
import type { Moves } from "./moves.js";
import { tableWrites } from "./tables/written.js";
import { isSame, sizeOf as sizeOfToken, type Token, tokensOf } from "./tokens.js";
import { hunksWritten } from "./writes.js";
import type { TextWrite } from "./writing.js";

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

/** The block a position is in, or the one after it. */
const blockAt = (doc: Node, pos: number): number => doc.resolve(pos).index(0);

/** The block after the one a position is in, or after the one before it. */
const blockAfter = (doc: Node, pos: number): number => {
  const resolved = doc.resolve(pos);
  return resolved.depth === 0 ? resolved.index(0) : resolved.index(0) + 1;
};

/** Blocks of two documents that differ: how many come before them in both, and which they are in each. */
interface Between {
  first: number;
  blocks: [was: readonly Node[], now: readonly Node[]];
}

/** The blocks from the first that two documents differ in to the last. */
export const blocksBetween = (was: Node, now: Node): Between | null => {
  const difference = differenceOf(was.content, now.content);
  if (difference === null) return null;
  const first = blockAt(was, difference.start);
  return { first, blocks: [was.children.slice(first, blockAfter(was, difference.was)), now.children.slice(first, blockAfter(now, difference.now))] };
};

/** A step: the document before it and after it, which positions it replaced, and where what it moves is noted. */
export interface Stepped {
  was: Node;
  now: Node;
  map: StepMap;
  moves: Moves;
}

/** What a step replaced: from where to where in the document before it, and in the one after. */
interface Range {
  was: [from: number, to: number];
  now: [from: number, to: number];
}

const rangesOf = (map: StepMap): Range[] => {
  const ranges: Range[] = [];
  map.forEach((...[wasFrom, wasTo, nowFrom, nowTo]) => {
    ranges.push({ was: [wasFrom, wasTo], now: [nowFrom, nowTo] });
  });
  return ranges;
};

/** Blocks in a row of a document, and the position that the first of them begins at. */
interface Blocks {
  nodes: readonly Node[];
  pos: number;
}

/** How many places of the text come in a node before a position in it. A block ends with its marker, and all of a table begin with theirs. */
const placesWithin = (node: Node, left: number): number => {
  if (left <= 0) return 0;
  return node.isTextblock ? left - 1 : Number(hasMarker(node)) + placesTo({ nodes: node.children, pos: 0 }, left - 1);
};

/** How many places of the text some nodes take up to a position. */
const placesTo = ({ nodes, pos }: Blocks, to: number): number => {
  let [places, left] = [0, to - pos];
  for (const node of nodes) {
    if (left < node.nodeSize) return places + placesWithin(node, left);
    places += sizeOf(node);
    left -= node.nodeSize;
  }
  return places;
};

/** Places of the text in a row that a step left alone, and how far it moved them. */
interface Stay {
  from: number;
  to: number;
  by: number;
}

/** What a step left alone: all before, between and after what it replaced. */
const staysOf = (ranges: readonly Range[], [was, now]: [Blocks, Blocks]): Stay[] => {
  const starts = [{ from: 0, by: 0 }, ...ranges.map((range) => ({ from: placesTo(was, range.was[1]), by: placesTo(now, range.now[1]) - placesTo(was, range.was[1]) }))];
  const ends = [...ranges.map((range) => placesTo(was, range.was[0])), Infinity];
  return starts.flatMap(({ from, by }, at) => ends.slice(at, at + 1).map((to) => ({ from, to, by })));
};

/** The place of each token. */
const placesOf = (tokens: readonly Token[]): number[] => {
  let next = 0;
  return tokens.map((token) => {
    const at = next;
    next += sizeOfToken(token);
    return at;
  });
};

/** Which tokens stay, each by its index before and after. One that letters before or after it became part of does not. */
const keptOf = (stays: readonly Stay[], [was, now]: [readonly Token[], readonly Token[]]): [number, number][] => {
  const [places, indexes] = [placesOf(was), new Map(placesOf(now).map((place, at) => [place, at]))];
  return was.flatMap((token, at): [number, number][] => {
    const place = Number(places[at]);
    const stay = stays.find(({ from, to }) => from <= place && place + sizeOfToken(token) <= to);
    const index = stay === undefined ? undefined : indexes.get(place + stay.by);
    return index !== undefined && isSame(token, now[index]) ? [[at, index]] : [];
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

/** The smallest range that holds two. */
const around = (one: Range, other: Range): Range => ({
  was: [Math.min(one.was[0], other.was[0]), Math.max(one.was[1], other.was[1])],
  now: [Math.min(one.now[0], other.now[0]), Math.max(one.now[1], other.now[1])],
});

/** The blocks that a range touches, before a step and after it, and how many blocks come before them. */
const touchedIn = ({ was, now }: Stepped, range: Range): { first: number; blocks: [Blocks, Blocks] } => {
  const first = blockAt(was, range.was[0]);
  const pos = was.children.slice(0, first).reduce((at, { nodeSize }) => at + nodeSize, 0);
  return { first, blocks: [{ nodes: was.children.slice(first, blockAfter(was, range.was[1])), pos }, { nodes: now.children.slice(first, blockAfter(now, range.now[1])), pos }] };
};

/**
 * What writes into the text what a step changed. Whatever the step left where it was stays what it was to Yjs, and of
 * what it replaced so does all that its replacement starts or ends with. A table may change in many places at once.
 */
export const stepWrites = (text: Y.Text, step: Stepped): Iterable<TextWrite> => {
  const [difference, ranges] = [differenceOf(step.was.content, step.now.content), rangesOf(step.map)];
  if (difference === null) return [];
  const { start, was, now } = difference;
  const { first, blocks } = touchedIn(step, ranges.reduce(around, { was: [start, was], now: [start, now] }));
  const at = startOf(step.was.children.slice(0, first));
  const table = tableWrites(text, { at, blocks: [blocks[0].nodes, blocks[1].nodes], moves: step.moves });
  if (table !== null) return table;
  const tokens: [Token[], Token[]] = [tokensOf(blocks[0].nodes), tokensOf(blocks[1].nodes)];
  const hunks = hunksAround(keptOf(staysOf(ranges, blocks), tokens), tokens).map(trimmed(tokens, isSame));
  return hunksWritten(text, { at, was: tokens[0], now: tokens[1], hunks, remade: step.moves.remade });
};
