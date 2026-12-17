import type { Node } from "prosemirror-model";
import type { StepMap } from "prosemirror-transform";
import { blockAfter, blockAt, differenceOf } from "./between.js";
import { hasMarker, sizeOf, startOf } from "./flat.js";
import { type Hunk, trimmed } from "./letters.js";
import { isSame, sizeOf as sizeOfToken, type Token } from "./tokens.js";

/** What a step replaced: from where to where in the document before it, and where it ends in the one after. */
export interface Replaced {
  was: [from: number, to: number];
  nowTo: number;
}

/** Where a document differs from another, or null where they are the same. */
export const differsIn = ([was, now]: [Node, Node]): Replaced | null => {
  const difference = differenceOf(was.content, now.content);
  return difference && { was: [difference.start, difference.was], nowTo: difference.now };
};

export const rangesOf = (map: StepMap): Replaced[] => {
  const ranges: Replaced[] = [];
  map.forEach((...[wasFrom, wasTo, , nowTo]) => {
    ranges.push({ was: [wasFrom, wasTo], nowTo });
  });
  return ranges;
};

/** PlacedBlocks in a row of a document, and the position that the first of them begins at. */
export interface PlacedBlocks {
  nodes: readonly Node[];
  pos: number;
}

/** How many places of the text come in a node before a position in it. A block ends with its marker, and all of a table begin with theirs. */
const placesWithin = (node: Node, left: number): number => {
  if (left <= 0) return 0;
  return node.isTextblock ? left - 1 : Number(hasMarker(node)) + placesTo({ nodes: node.children, pos: 0 }, left - 1);
};

/** How many places of the text some nodes take up to a position. */
const placesTo = ({ nodes, pos }: PlacedBlocks, to: number): number => {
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

/** What a step left alone: all between and after what it replaced. */
const staysOf = (ranges: readonly Replaced[], [was, now]: [PlacedBlocks, PlacedBlocks]): Stay[] =>
  ranges.map((range, at) => {
    const next = ranges[at + 1];
    const from = placesTo(was, range.was[1]);
    return { from, to: next === undefined ? Infinity : placesTo(was, next.was[0]), by: placesTo(now, range.nowTo) - from };
  });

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
  const [places, nowPlaces] = [placesOf(was), placesOf(now)];
  const indexes = new Map(now.map((token, at): [number, [number, Token]] => [Number(nowPlaces[at]), [at, token]]));
  return was.flatMap((token, at): [number, number][] => {
    const place = Number(places[at]);
    const stay = stays.find(({ from, to }) => from <= place && place + sizeOfToken(token) <= to);
    const pair = stay === undefined ? undefined : indexes.get(place + stay.by);
    return pair !== undefined && isSame(token, pair[1]) ? [[at, pair[0]]] : [];
  });
};

/** What goes and comes between the tokens that stay. */
const hunksAround = (kept: readonly [number, number][], [was, now]: [readonly Token[], readonly Token[]]): Hunk[] => {
  let next = { was: 0, now: 0 };
  return [...kept, [was.length, now.length] as const].map(([wasAt, nowAt]) => {
    const hunk = { was: next.was, now: next.now, gone: wasAt - next.was, come: nowAt - next.now };
    next = { was: wasAt + 1, now: nowAt + 1 };
    return hunk;
  });
};

/** The smallest range that holds two. */
export const around = (one: Replaced, other: Replaced): Replaced => ({
  was: [Math.min(one.was[0], other.was[0]), Math.max(one.was[1], other.was[1])],
  nowTo: Math.max(one.nowTo, other.nowTo),
});

/** The blocks that a range touches, before a step and after it, and the place of the text that they begin at. */
export const touchedIn = ([was, now]: [Node, Node], range: Replaced): { at: number; blocks: [PlacedBlocks, PlacedBlocks] } => {
  const first = blockAt(was, range.was[0]);
  const pos = was.children.slice(0, first).reduce((at, { nodeSize }) => at + nodeSize, 0);
  return { at: startOf(was.children.slice(0, first)), blocks: [{ nodes: was.children.slice(first, blockAfter(was, range.was[1])), pos }, { nodes: now.children.slice(first, blockAfter(now, range.nowTo)), pos }] };
};

/** What goes and comes of the blocks around what a step replaced, when all that it left alone stays. */
export const hunksOf = (ranges: readonly Replaced[], [blocks, tokens]: [[PlacedBlocks, PlacedBlocks], [readonly Token[], readonly Token[]]]): Hunk[] =>
  hunksAround(keptOf(staysOf(ranges, blocks), tokens), tokens).map(trimmed(tokens, isSame));
