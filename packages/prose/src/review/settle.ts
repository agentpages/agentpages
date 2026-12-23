import type { Node } from "prosemirror-model";
import { ReplaceStep, type Transform } from "prosemirror-transform";
import type { LetterRange } from "../edit/change.js";
import { coversOf, isSameCover, type Spanned } from "../model/spans.js";
import { isComingOrGoing, markOf } from "./marks.js";

/** A node in a document, where it is, and what holds it. */
interface Placed {
  node: Node;
  pos: number;
  parent: Node;
}

/** How something that a step put in whole came into a document: as a block of its own, or from another place. Letters typed among what was there came neither way. */
type Coming = "new" | "moved" | undefined;

/** What a step put into a document. */
interface Arrival extends LetterRange {
  edit: Transform;
  /** Where a node stands that stood at a position right after the step, if it is still there. */
  placeOf: (node: Node, pos: number) => number | undefined;
  /** Where letters stand that stood in a range right after the step. */
  rangeOf: (range: LetterRange) => LetterRange;
  isKnown: (placed: Placed) => boolean;
  /** The suggestion all of it is part of, if any. */
  mine: Spanned;
}

const nameOf = ({ attrs }: Node): unknown => attrs.column ?? attrs.id;

/** What a block, a row or a cell is the same by. A block that is written anew can be of another type. */
const keyOf = ({ node, parent }: Placed): string => (node.type.name === "cell" ? `${String(parent.attrs.id)} ${String(nameOf(node))}` : String(nameOf(node)));

/** What the blocks, rows and cells of a document are the same by, and how many are: two that people made at once can have one name for a moment. */
const keysIn = (doc: Node): Map<string, number> => {
  const keys = new Map<string, number>();
  doc.descendants((...[node, pos, parent]) => {
    const key = keyOf({ node, pos, parent: parent ?? doc });
    keys.set(key, (keys.get(key) ?? 0) + 1);
    return !node.isTextblock;
  });
  return keys;
};

/** Says that something has some spans and no others. */
export const setCovers = (edit: Transform, [pos, covers]: [number, Spanned]): void => {
  const was = coversOf(edit.doc.nodeAt(pos) ?? edit.doc);
  if (was.length === covers.length && was.every((cover, at) => isSameCover(cover, covers[at] ?? cover))) return;
  edit.setNodeAttribute(pos, "spans", covers.length === 0 ? null : covers);
};

/** Letters have the spans of their suggestion in place of those they came with, and a copy of commented words has no comment. */
const lettersSettled = ({ edit, mine }: Arrival, { from, to, coming }: LetterRange & { coming: Coming }): void => {
  edit.removeMark(from, to, markOf(edit.doc, "ins")).removeMark(from, to, markOf(edit.doc, "del"));
  if (coming === "new") edit.removeMark(from, to, markOf(edit.doc, "comment"));
  for (const { fields } of mine) edit.addMark(from, to, markOf(edit.doc, "ins").create(fields));
};

/** The end of a block comes or goes with its marker. What else is said of the block stays with the block. */
const endSettled = (edit: Transform, { pos, ending, isNew }: { pos: number; ending: Spanned; isNew: boolean }): void => {
  const covers = coversOf(edit.doc.nodeAt(pos) ?? edit.doc);
  setCovers(edit, [pos, [...(isNew ? [] : covers.filter((cover) => !isComingOrGoing(cover))), ...ending]]);
};

const comingOf = (placed: Placed, { from, to, isKnown }: Arrival): Coming => {
  if (placed.pos < from || placed.pos + placed.node.nodeSize > to) return undefined;
  return isKnown(placed) ? "moved" : "new";
};

/** A block that comes whole has the spans of what it comes with. One that the step began the end of ends with them. */
const markerSettled = ({ edit, from, placeOf, mine }: Arrival, { node, pos, coming }: { node: Node; pos: number; coming: Coming }): void => {
  const at = placeOf(node, pos);
  if (at === undefined) return;
  if (coming === "new") setCovers(edit, [at, mine]);
  else if (node.isTextblock && pos < from) endSettled(edit, { pos: at, ending: mine, isNew: false });
};

/** The textblock that letters at a position are in. Only a cell is told by what holds it, so the document stands for that. */
const blockAt = (doc: Node, pos: number): Placed => {
  const $pos = doc.resolve(pos);
  return { node: $pos.parent, pos: $pos.before(), parent: doc };
};

/** Settles letters as their block came. */
const inlineSettled = (arrival: Arrival, { node, pos, now }: { node: Node; pos: number; now: Node }): void => {
  const { from, to, rangeOf } = arrival;
  const around = comingOf(blockAt(now, pos), arrival);
  if (around !== "moved") lettersSettled(arrival, { ...rangeOf({ from: Math.max(from, pos), to: Math.min(to, pos + node.nodeSize) }), coming: around });
};

/** Settles what a step put into a document, which it may have ended in two. */
const insideSettled = (now: Node, arrival: Arrival): void => {
  now.nodesBetween(arrival.from, arrival.to, (...[node, pos, parent]) => {
    if (node.isInline) inlineSettled(arrival, { node, pos, now });
    else markerSettled(arrival, { node, pos, coming: comingOf({ node, pos, parent: parent ?? now }, arrival) });
  });
};

const textAt = (doc: Node, pos: number): Node | undefined => {
  const { parent } = doc.resolve(pos);
  return parent.isTextblock ? parent : undefined;
};

/** The block that a step ends in ends as the one it ended in did. What follows the step in that one follows it in this. */
const endKept = (arrival: Arrival, { last, now, known }: { last: Node; now: Node; known: Map<string, number> }): void => {
  const end = blockAt(now, arrival.to);
  const pos = arrival.placeOf(end.node, end.pos);
  if (pos !== undefined) endSettled(arrival.edit, { pos, ending: coversOf(last).filter(isComingOrGoing), isNew: !known.has(keyOf(end)) });
};

/**
 * Makes the spans right of what a step of an edit put in, which is part of a suggestion or of none. The block that the
 * step ends in still ends as it did.
 */
export const stepSettled = (edit: Transform, { at, was, mine }: { at: number; was: Node; mine: Spanned }): void => {
  const [step, now, later] = [edit.steps[at], edit.docs[at + 1] ?? edit.doc, edit.mapping.slice(at + 1)];
  if (!(step instanceof ReplaceStep)) return;
  const range = { from: step.from, to: step.from + step.slice.size };
  const placeOf = (node: Node, pos: number): number | undefined => {
    const [place, found] = [later.map(pos), edit.doc.nodeAt(later.map(pos))];
    return found !== null && found.type === node.type && nameOf(found) === nameOf(node) ? place : undefined;
  };
  const rangeOf = ({ from, to }: LetterRange): LetterRange => {
    const start = later.map(from);
    return { from: start, to: Math.max(start, later.map(to, -1)) };
  };
  const [known, left] = [keysIn(edit.before), keysIn(edit.doc)];
  const isKnown = (placed: Placed): boolean => nameOf(placed.node) !== null && (known.get(keyOf(placed)) ?? 0) >= Math.max(1, left.get(keyOf(placed)) ?? 0);
  const [last, arrival] = [textAt(was, step.to), { ...range, edit, placeOf, rangeOf, isKnown, mine }];
  insideSettled(now, arrival);
  if (last !== undefined) endKept(arrival, { last, now, known });
};

/**
 * Makes the spans of an edit right. What is typed inside commented words has the comment too, as it is part of what the
 * comment is about. What is typed inside a suggestion is no part of it: that is only what its author proposed. A copy
 * of words has neither.
 */
export const settled = (edit: Transform): void => {
  edit.docs.forEach((was, at) => { stepSettled(edit, { at, was, mine: [] }); });
};
