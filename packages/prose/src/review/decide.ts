import type { Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import { nameOf } from "../model/flat.js";
import type { Cover } from "../model/schema.js";
import { coversOf } from "../model/spans.js";
import { becomingOf, isSuggesting, nodeFrom } from "./marks.js";
import { resolved } from "./resolve.js";
import { setCovers } from "./settle.js";

/** What is done about a suggestion, or about all with `all`. */
export interface Decision {
  suggestion: string;
  accept: boolean;
}

/** Something with a marker that a span of a kind is on, and where it is. */
interface Proposal {
  pos: number;
  node: Node;
  cover: Cover;
}

const isOf =
  ({ suggestion }: Decision) =>
  (cover: Cover): boolean =>
    isSuggesting(cover) && (suggestion === "all" || cover.fields.s === suggestion);

const proposalsIn = (doc: Node, [decision, kind]: [Decision, "set" | "move"]): Proposal[] => {
  const all: Proposal[] = [];
  const isAsked = isOf(decision);
  doc.descendants((node, pos) => {
    for (const cover of coversOf(node).filter((each) => each.kind === kind && isAsked(each))) all.push({ pos, node, cover });
  });
  return all;
};

const allSet = (edit: Transform, decision: Decision): void => {
  for (const { pos, cover } of proposalsIn(edit.doc, [decision, "set"])) {
    for (const [name, value] of becomingOf(cover)) edit.setNodeAttribute(pos, name, value);
  }
};

/** Where something goes: after the block of a name, or first among its siblings. Nowhere when that is gone. */
const targetOf = (doc: Node, { pos, after }: { pos: number; after: unknown }): number | undefined => {
  if (after === "") return doc.resolve(pos).posAtIndex(0);
  let found: number | undefined;
  doc.descendants((node, place) => {
    if (node.attrs.id === after) found = place + node.nodeSize;
    return !node.isTextblock;
  });
  return found;
};

/** Puts something after what a span names. Where that is gone, it stays where it is. A cell that it leaves gets an empty block. */
const moved = (edit: Transform, { pos, node, cover }: Proposal): void => {
  setCovers(edit, [pos, coversOf(node).filter((other) => other !== cover)]);
  const now = nodeFrom(edit.doc, pos);
  const target = targetOf(edit.doc, { pos, after: cover.fields.after });
  if (target === undefined) return;
  edit.insert(target, now);
  const from = edit.mapping.slice(edit.steps.length - 1).map(pos);
  edit.delete(from, from + now.nodeSize);
};

/** Moves what a suggestion moves, what another goes after before that. */
const allMoved = (edit: Transform, decision: Decision): void => {
  const left = proposalsIn(edit.doc, [decision, "move"]);
  const names = new Set(left.map(({ node }) => nameOf(node)));
  const next = left.find(({ cover }) => !names.has(cover.fields.after)) ?? left[0];
  if (next === undefined) return;
  moved(edit, next);
  allMoved(edit, decision);
};

/** Accepts or rejects a suggestion, or all of them: what it proposes is done, or it is as if it was never proposed. */
export const decided = (edit: Transform, decision: Decision): void => {
  if (decision.accept) {
    allMoved(edit, decision);
    allSet(edit, decision);
  }
  const goes = ({ kind }: Cover): boolean => kind === (decision.accept ? "del" : "ins");
  resolved(edit, { from: 0, to: edit.doc.content.size, isSettled: isOf(decision), goes });
};
