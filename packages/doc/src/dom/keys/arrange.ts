import { depthOf } from "@agentpages/prose";
import { Fragment, type Node } from "prosemirror-model";
import { type EditorState, NodeSelection, TextSelection, type Transaction } from "prosemirror-state";
import { moving } from "../live/binding.js";
import { attrsOf, blocksOf, endOf, type Placed, wholeOf } from "../schema/blocks.js";
import type { Edit } from "./edits.js";

/** Blocks that follow each other, with what they hold. */
export interface BlockRun {
  from: number;
  to: number;
  nodes: Node[];
  /** How deep the least deep is. */
  depth: number;
}

/** Where blocks go, and how deep. */
export interface Destination {
  pos: number;
  depth: number;
}

const runOf = (blocks: readonly Placed[]): BlockRun => ({
  from: blocks[0]?.pos ?? 0,
  to: Math.max(0, ...blocks.map(endOf)),
  nodes: blocks.map(({ node }) => node),
  depth: Math.min(...blocks.map(({ node }) => depthOf(node))),
});

/** The selected blocks and what they hold. */
export const selectedRun = ({ doc, selection: { $from, $to } }: Pick<EditorState, "doc" | "selection">): BlockRun => {
  const blocks = blocksOf(doc);
  const first = Math.min($from.index(0), blocks.length - 1);
  const last = Math.max(first, $to.indexAfter(0) - 1);
  const ends = Array.from({ length: last - first + 1 }, (_each, at) => first + at + wholeOf(blocks, first + at).length);
  return runOf(blocks.slice(first, Math.max(...ends)));
};

const deeper = (node: Node, by: number): Node => (by === 0 ? node : node.type.create({ ...attrsOf(node), depth: depthOf(node) + by }, node.content));

const deepened = ({ tr }: EditorState, { run: { nodes, from }, by }: { run: BlockRun; by: number }): Transaction => {
  let pos = from;
  for (const node of nodes) {
    tr.setNodeAttribute(pos, "depth", depthOf(node) + by);
    pos += node.nodeSize;
  }
  return tr;
};

/** Takes a run of blocks to another place, with the caret in them where it was. */
const transplanted = ({ tr: edit, selection }: EditorState, { run: { from, to, nodes }, pos }: { run: BlockRun; pos: number }): Transaction => {
  const start = pos < from ? pos : pos - (to - from);
  moving(edit, { nodes, from: edit.doc.resolve(from).index(), index: edit.doc.resolve(pos).index() });
  edit.delete(from, to).insert(start, Fragment.from(nodes));
  const within = (place: number): number => Math.min(Math.max(place, from), to) - from + start;
  if (selection instanceof NodeSelection) return edit.setSelection(NodeSelection.create(edit.doc, within(selection.from)));
  return edit.setSelection(TextSelection.between(edit.doc.resolve(within(selection.anchor)), edit.doc.resolve(within(selection.head))));
};

/** Puts blocks somewhere else. Where they are already, only their depth changes. */
export const relocate = (state: EditorState, { run, pos, depth }: Destination & { run: BlockRun }): Transaction | undefined => {
  const by = depth - run.depth;
  if (pos < run.from || pos > run.to) return transplanted(state, { run: { ...run, nodes: run.nodes.map((node) => deeper(node, by)) }, pos });
  const isEdge = pos === run.from || pos === run.to;
  return isEdge && by !== 0 ? deepened(state, { run, by }) : undefined;
};

const above = (blocks: readonly Placed[], { from, depth }: BlockRun): Destination | undefined => {
  const before = blocks.findLast(({ node, pos }) => pos < from && depthOf(node) <= depth);
  return before && { pos: before.pos, depth: depthOf(before.node) };
};

const below = (blocks: readonly Placed[], { to }: BlockRun): Destination | undefined => {
  const at = blocks.findIndex(({ pos }) => pos === to);
  const last = wholeOf(blocks, at).at(-1);
  return at === -1 || blocks[at] === undefined || last === undefined ? undefined : { pos: endOf(last), depth: depthOf(blocks[at].node) };
};

/** Moves the selected blocks past the one above or below. */
export const move =
  (to: "up" | "down"): Edit =>
  (state) => {
    const run = selectedRun(state);
    const blocks = blocksOf(state.doc);
    const destination = to === "up" ? above(blocks, run) : below(blocks, run);
    return destination && relocate(state, { run, ...destination });
  };

/** Puts a copy of the selected blocks after them. */
export const duplicate: Edit = (state) => {
  const { nodes, to } = selectedRun(state);
  return state.tr.insert(to, nodes.map((node) => node.type.create({ ...attrsOf(node), id: null }, node.content)));
};

/** Removes the selected blocks. */
export const removeBlocks: Edit = (state) => {
  const { from, to } = selectedRun(state);
  const edit = state.tr.delete(from, to);
  return edit.setSelection(TextSelection.near(edit.doc.resolve(from)));
};

const setAll = (state: EditorState, [name, valueOf]: [string, (at: number) => unknown]): Transaction => {
  const { $from, $to } = state.selection;
  const texts = blocksOf(state.doc).slice($from.index(0), $to.indexAfter(0)).filter(({ node }) => node.isTextblock);
  return texts.reduce((edit, ...[{ pos }, at]) => edit.setNodeAttribute(pos, name, valueOf(at)), state.tr);
};

/** Aligns the selected blocks. */
export const align =
  (to: string): Edit =>
  (state) =>
    setAll(state, ["align", () => (to === "left" ? null : to)]);

/** Starts the selected list at a number. */
export const startAt =
  (number: number): Edit =>
  (state) =>
    setAll(state, ["start", (at) => (at === 0 ? number : null)]);
