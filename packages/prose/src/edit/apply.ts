import { Fragment, type Node, Slice } from "prosemirror-model";
import { ReplaceStep, Transform } from "prosemirror-transform";
import type { Change, Range, Splice } from "./change.js";

const overlap = (one: Range, other: Range): boolean => one.from < other.to && other.from < one.to;

const isInsert = ({ from, to }: Range): boolean => from === to;

const splice = (edit: Transform, { from, to, nodes }: Splice): void => {
  const start = edit.mapping.map(from, 1);
  const end = isInsert({ from, to }) ? start : edit.mapping.map(to, -1);
  edit.step(new ReplaceStep(start, end, new Slice(Fragment.from([...nodes]), 0, 0)));
};

const touch = (one: Change, other: Change): boolean => one.reach.some((range) => other.reach.some((another) => overlap(range, another)));

/** Two changes of the same words or blocks, if there are two. */
export const clashIn = (changes: readonly Change[]): [number, number] | undefined =>
  changes.flatMap((change, second) =>
    changes.slice(0, second).flatMap((earlier, first): [number, number][] => (touch(earlier, change) ? [[first, second]] : [])),
  )[0];

/** Applies changes of one document. What is inserted goes first, so that it stays beside what another change replaces. */
export const applied = (doc: Node, changes: readonly Change[]): Transform => {
  const edit = new Transform(doc);
  const splices = changes.flatMap((change) => change.splices);
  for (const one of [...splices.filter(isInsert), ...splices.filter((other) => !isInsert(other))]) splice(edit, one);
  return edit;
};
