import { diffArrays } from "diff";
import { Fragment, type Node } from "prosemirror-model";
import { hashOf } from "../model/hash.js";
import { least, most } from "../model/numbers.js";
import { type Block, deeperBy, depthOf, endOf, isKind, isTable, withAttrs } from "../model/places.js";
import type { LetterRange, Splice } from "./change.js";
import { tableSucceeding } from "./tables/successor.js";

const hashes = (nodes: readonly Node[]): string[] => nodes.map((node) => hashOf([node]));

/** An item that went on with a list still does, whatever number is written before it. */
const goesOn = (node: Node, was: Node): boolean => isKind(node, "ordered") && isKind(was, "ordered") && was.attrs.start === null;

/** A table written in the place of a table keeps what it can of it. */
const succeeded = (node: Node, was: Node | undefined): Node => (was !== undefined && isTable(node) && isTable(was) ? tableSucceeding(node, was) : node);

const namedAs = (node: Node, was: Node | undefined): Node => {
  const id: unknown = node.attrs.id ?? was?.attrs.id ?? null;
  return withAttrs(succeeded(node, was), was !== undefined && goesOn(node, was) ? { id, start: null } : { id });
};

/** New blocks with the ids of those they replace: the same blocks first, and then one by one what is between them. */
const asSuccessors = (was: readonly Node[], now: readonly Node[]): Node[] => {
  const all: Node[][] = [];
  let [wasAt, nowAt] = [0, 0];
  let gone: Node[] = [];
  for (const { count, added, removed } of diffArrays(hashes(was), hashes(now))) {
    if (added) {
      const before = gone;
      all.push(now.slice(nowAt, nowAt + count).map((node, at) => namedAs(node, before[at])));
    } else if (!removed) all.push(was.slice(wasAt, wasAt + count));
    gone = removed ? was.slice(wasAt, wasAt + count) : [];
    wasAt += added ? 0 : count;
    nowAt += removed ? 0 : count;
  }
  return all.flat();
};

export const deeper = (nodes: readonly Node[], by: number): Node[] => nodes.map((node) => withAttrs(node, { depth: deeperBy(depthOf(node), by) }));

export const rangeOf = (blocks: readonly Block[]): LetterRange => ({ from: least(blocks.map(({ pos }) => pos)), to: most(blocks.map(endOf)) });

/** Whether some blocks follow each other. */
export const areTogether = (blocks: readonly Block[]): boolean => {
  const { from, to } = rangeOf(blocks);
  return blocks.reduce((at, { node }) => at + node.nodeSize, from) === to;
};

/** New blocks in the place of some that follow each other. */
export const succeeding = (was: readonly Block[], nodes: readonly Node[]): Splice => ({
  ...rangeOf(was),
  content: Fragment.from(asSuccessors(was.map(({ node }) => node), nodes)),
});
