import { type Node, Slice } from "prosemirror-model";
import { ReplaceStep, Transform } from "prosemirror-transform";
import type { OpChange, LetterRange, Splice } from "./change.js";

const overlap = (one: LetterRange, other: LetterRange): boolean => one.from < other.to && other.from < one.to;

const isInsert = ({ from, to }: LetterRange): boolean => from === to;

/** Does one change. Blocks in the place of letters split the block of those: the first and the last are its halves. */
const splice = (edit: Transform, { from, to, content }: Splice): void => {
  const start = edit.mapping.map(from, 1);
  const end = isInsert({ from, to }) ? start : edit.mapping.map(to, -1);
  const open = Number(content.firstChild?.isTextblock === true && edit.doc.resolve(start).parent.isTextblock);
  edit.step(new ReplaceStep(start, end, new Slice(content, open, open)));
};

const isStyle = ({ splices }: OpChange): boolean => splices.length === 0;

const touch = (one: OpChange, other: OpChange): boolean =>
  !(isStyle(one) && isStyle(other)) && one.reach.some((range) => other.reach.some((another) => overlap(range, another)));

/** Two changes of the same words or blocks, if there are two. */
export const clashIn = (changes: readonly OpChange[]): [number, number] | undefined =>
  changes.flatMap((change, second) =>
    changes.slice(0, second).flatMap((earlier, first): [number, number][] => (touch(earlier, change) ? [[first, second]] : [])),
  )[0];

/** Applies changes of one document. What is inserted goes first, so that it stays beside what another change replaces. */
export const applied = (doc: Node, changes: readonly OpChange[]): Transform => {
  const edit = new Transform(doc);
  for (const { restyle } of changes) restyle?.(edit);
  const splices = changes.flatMap((change) => change.splices);
  for (const one of [...splices.filter(isInsert), ...splices.filter((other) => !isInsert(other))]) splice(edit, one);
  return edit;
};
