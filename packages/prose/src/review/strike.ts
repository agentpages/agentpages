import type { Node, Slice } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import type { LetterRange } from "../edit/change.js";
import type { Cover } from "../model/schema.js";
import { coversOf } from "../model/spans.js";
import { type AuthoredSuggestion, coverOf, coversIn, isBy, markOf } from "./marks.js";
import { resolved } from "./resolve.js";
import { setCovers, stepSettled } from "./settle.js";

/** Letters and blocks that an edit took away and a suggestion keeps: how much there is of them right before a place of the edit. */
interface Kept {
  at: number;
  size: number;
}

/** An edit made as a suggestion, as far as it is made. */
export interface Proposing {
  edit: Transform;
  by: AuthoredSuggestion;
  kept: Kept[];
  /** Whether a block that goes from here comes back elsewhere, so that it stays with what is proposed for it. */
  isMoving: (node: Node) => boolean;
}

/** Where a place of the edited document is in the suggestion: after what is kept right before it, or before that. */
export const placeIn = ({ kept }: Pick<Proposing, "kept">, [pos, side]: [number, -1 | 1]): number =>
  kept.reduce((place, { at, size }) => (at < pos || (at === pos && side > 0) ? place + size : place), pos);

const isOwn = (node: Node, by: AuthoredSuggestion): boolean => coversIn(node).some((cover) => cover.kind === "ins" && isBy(by)(cover));

/** Whether all of a block is what its author proposes, so that it changes at once. */
export const isAllOwn = (node: Node, by: AuthoredSuggestion): boolean => isOwn(node, by) && node.children.every((held) => (held.isInline ? isOwn(held, by) : isAllOwn(held, by)));

const isGone = (node: Node, by: AuthoredSuggestion): boolean => coversIn(node).some((cover) => cover.kind === "del" && isBy(by)(cover));

/** Says that a node goes, or as many of its letters as are in a range, or the end of a block that ends in it. */
const struckNode = ({ edit, by }: Proposing, { node, pos, from, to }: LetterRange & { node: Node; pos: number }): void => {
  const [end, cover] = [pos + node.nodeSize, coverOf(by, { kind: "del" })];
  if (isGone(node, by) || end <= from) return;
  if (node.isInline) edit.addMark(Math.max(from, pos), Math.min(to, end), markOf(node, "del").create(cover.fields));
  else if (end <= to && (pos >= from || node.isTextblock)) setCovers(edit, [pos, [...coversOf(node), cover]]);
};

/** Says that letters and ends of blocks in a range go. What the author proposed goes at once. Returns where the range ends then. */
const struck = (proposing: Proposing, { from, to }: LetterRange): number => {
  const { edit, by, isMoving } = proposing;
  const before = edit.steps.length;
  resolved(edit, { from, to, isSettled: (cover) => cover.kind === "ins" && isBy(by)(cover), goes: () => true, isMoving });
  const end = edit.mapping.slice(before).map(to, -1);
  edit.doc.nodesBetween(from, end, (node, pos) => {
    if (isMoving(node)) return false;
    struckNode(proposing, { node, pos, from, to: end });
    return true;
  });
  return end;
};

/** A block that is split at its start stays the second of the two, so that the empty one before it is all that comes. */
const splitKept = (edit: Transform, { at, slice }: { at: number; slice: Slice }): void => {
  if (slice.openStart !== 1 || slice.openEnd !== 1) return;
  const $at = edit.doc.resolve(at);
  const [first, next] = [$at.parent, edit.doc.nodeAt($at.after())];
  if (first.content.size > 0 || !first.isTextblock || next?.isTextblock !== true || next.content.size === 0) return;
  edit.setNodeAttribute($at.before(), "id", next.attrs.id).setNodeAttribute($at.after(), "id", first.attrs.id);
};

/** A range of an edited document, and what comes in its place. */
export interface Replacing extends LetterRange {
  slice: Slice;
}

/** Puts a slice into the suggestion, and before it keeps what it takes the place of. */
export const replaced = (proposing: Proposing, { from, to, slice }: Replacing): void => {
  const { edit, by, kept } = proposing;
  const size = edit.doc.content.size;
  const end = struck(proposing, { from: placeIn(proposing, [from, 1]), to: placeIn(proposing, [to, from === to ? 1 : -1]) });
  if (slice.size > 0) {
    edit.replace(end, end, slice);
    stepSettled(edit, { at: edit.steps.length - 1, mine: [coverOf(by, { kind: "ins" })] });
    splitKept(edit, { at: end, slice });
  }
  const grown = slice.size - (to - from);
  const within = kept.filter(({ at }) => at > from && at < to).reduce((sum, { size: held }) => sum + held, 0);
  const later = kept.filter(({ at }) => at > from && at >= to).map(({ at, size: held }) => ({ at: at + grown, size: held }));
  proposing.kept = [...kept.filter(({ at }) => at <= from), { at: from, size: edit.doc.content.size - size - grown + within }, ...later];
};

/** Says something of a node of the edited document in place of what its author said of that kind before, or takes that back. */
export const proposedOf = ({ edit, by }: Proposing, { pos, kind, more }: { pos: number; kind: "set" | "move"; more?: Cover["fields"] }): void => {
  const others = coversOf(edit.doc.nodeAt(pos) ?? edit.doc).filter((cover) => !(cover.kind === kind && isBy(by)(cover)));
  setCovers(edit, [pos, more === undefined ? others : [...others, coverOf(by, { kind, more })]]);
};
