import { Fragment, Mark, type Node } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import { ReplaceStep } from "prosemirror-transform";

/** Whether two fragments differ: then both ends of what differs are found. */
const isFound = <A, B>(found: [A | null, B | null]): found is [A, B] => !found.includes(null);

/** Replaces what differs between what is at a position of the editor and what a node holds. */
export const contentReplaced = (tr: Transaction, [from, was, now]: [number, Fragment, Node]): void => {
  const found: [number | null, { a: number; b: number } | null] = [was.findDiffStart(now.content), was.findDiffEnd(now.content)];
  if (!isFound(found)) return;
  const [start, end] = found;
  const overlap = Math.max(0, start - Math.min(end.a, end.b));
  tr.step(new ReplaceStep(from + start, from + end.a + overlap, now.slice(start, end.b + overlap)));
};

const unmarked = (content: Fragment): Fragment => Fragment.from(content.content.map((node) => node.mark(Mark.none)));

/** Gives letters the marks of others, in the same order. */
const remarked = (tr: Transaction, [from, to, marks]: [number, number, readonly Mark[]]): void => {
  tr.removeMark(from, to);
  for (const mark of marks) tr.addMark(from, to, mark);
};

/** Makes the words at a position of the editor those of a block: the letters that differ, and then the marks, so that a caret among letters that only get another mark stays. */
export const wordsReplaced = (tr: Transaction, [from, was, now]: [number, Fragment, Node]): void => {
  contentReplaced(tr, [from, unmarked(was), now.copy(unmarked(now.content))]);
  now.forEach((node, offset) => {
    const [start, end] = [from + offset, from + offset + node.nodeSize];
    const isOther = new Set<boolean>();
    tr.doc.nodesBetween(start, end, ({ isInline, marks }) => { isOther.add(isInline && !Mark.sameSet(marks, node.marks)); });
    if (isOther.has(true)) remarked(tr, [start, end, node.marks]);
  });
};
