import type { Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import type { LetterRange } from "../edit/change.js";
import { isBlank } from "../model/places.js";
import { nameOf } from "../model/flat.js";
import type { Cover } from "../model/schema.js";
import { coversOf } from "../model/spans.js";
import { coversIn, isComingOrGoing } from "./marks.js"
import { spansOn } from "../model/spans.js";
import { setCovers } from "./settle.js";

/** Which spans of suggestions are settled in some of a document, and whether what has one then goes. */
export interface Verdict extends LetterRange {
  isSettled: (cover: Cover) => boolean;
  goes: (cover: Cover) => boolean;
  /** Whether a block is left as it is, with all that is in it. */
  isMoving?: (node: Node) => boolean;
}

/** An edit that settles spans, and which. */
interface Resolving {
  edit: Transform;
  verdict: Verdict;
}

/** A node, and where it is. */
interface Placed {
  node: Node;
  pos: number;
}

const isGoing = (node: Node, { isSettled, goes }: Verdict): boolean => coversIn(node).some((cover) => isSettled(cover) && goes(cover));

const endOf = ({ node, pos }: Placed): number => pos + node.nodeSize;

const isIn = (placed: Placed, { from, to }: LetterRange): boolean => placed.pos >= from && endOf(placed) <= to;

/** Whether a node goes with all that is in it. What a cell was filled with when its last block moved goes too. */
const isAllGoing = (placed: Placed, verdict: Verdict): boolean => {
  const { node, pos } = placed;
  if (node.isInline) return isGoing(node, verdict);
  if (nameOf(node) === null && isBlank(node)) return true;
  return isIn(placed, verdict) && verdict.isMoving?.(node) !== true && isGoing(node, verdict) && placedIn(node, pos).every((held) => isAllGoing(held, verdict));
};

const placedIn = (parent: Node, pos: number): Placed[] => {
  const placed: Placed[] = [];
  parent.forEach((node, offset) => {
    placed.push({ node, pos: pos + 1 + offset });
  });
  return placed;
};

/** Letters go, or stay without the spans that are settled. */
const lettersResolved = ({ edit, verdict }: Resolving, placed: Placed): void => {
  const { node, pos } = placed;
  const [from, to] = [Math.max(pos, verdict.from), Math.min(endOf(placed), verdict.to)];
  if (isGoing(node, verdict)) edit.delete(from, to);
  else for (const mark of node.marks.filter((each) => spansOn([each]).some(verdict.isSettled))) edit.removeMark(from, to, mark);
};

/** The end of a block goes, and with it the block: what is left of it begins the next one, which ends as it did. Without a next one it stays. */
const endGone = (edit: Transform, pos: number): void => {
  const node = edit.doc.nodeAt(pos);
  const end = pos + (node?.nodeSize ?? 0);
  const next = edit.doc.nodeAt(end);
  if (node === null || next?.isTextblock !== true) return;
  edit.delete(end - 1, end + 1);
  setCovers(edit, [pos, [...coversOf(node).filter((cover) => !isComingOrGoing(cover)), ...coversOf(next).filter(isComingOrGoing)]]);
};

/** Whether what holds a node may be left without it. */
const canGo = (edit: Transform, pos: number): boolean => {
  const { parent } = edit.doc.resolve(pos);
  return parent.childCount > 1 || parent.type.validContent(parent.content.cut(0, 0));
};

/** Settles the spans of a node that stays, or ends in the range, after those of what is in it. */
const nodeResolved = (resolving: Resolving, placed: Placed): void => {
  const { edit, verdict } = resolving;
  const { node, pos } = placed;
  allResolved(resolving, placedIn(node, pos));
  const isEnding = node.isTextblock && endOf(placed) <= verdict.to;
  if (!isEnding && !isIn(placed, verdict)) return;
  setCovers(edit, [pos, coversOf(node).filter((cover) => !verdict.isSettled(cover))]);
  if (node.isTextblock && isGoing(node, verdict)) endGone(edit, pos);
};

/** Settles spans in some nodes that follow each other, from the last to the first, so that no place moves before it is used. */
const allResolved = (resolving: Resolving, nodes: readonly Placed[]): void => {
  const { edit, verdict } = resolving;
  const touched = nodes.filter((placed) => placed.pos < verdict.to && endOf(placed) > verdict.from && verdict.isMoving?.(placed.node) !== true);
  for (const placed of touched.toReversed()) {
    if (placed.node.isInline) lettersResolved(resolving, placed);
    else if (isGoing(placed.node, verdict) && isAllGoing(placed, verdict) && canGo(edit, placed.pos)) edit.delete(placed.pos, endOf(placed));
    else nodeResolved(resolving, placed);
  }
};

/** Settles spans of suggestions in some of a document: what has them goes, or stays as if it was never suggested otherwise. */
export const resolved = (edit: Transform, verdict: Verdict): void => {
  allResolved({ edit, verdict }, placedIn(edit.doc, -1));
};
