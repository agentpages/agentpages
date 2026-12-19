import { type Node, Slice } from "prosemirror-model";
import { ReplaceStep, Transform } from "prosemirror-transform";
import { type ProseRefusal, Refused } from "../model/refusal.js";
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
const clashIn = (changes: readonly OpChange[]): [number, number] | undefined =>
  changes.flatMap((change, second) =>
    changes.slice(0, second).flatMap((earlier, first): [number, number][] => (touch(earlier, change) ? [[first, second]] : [])),
  )[0];

/** What some changes of one op do together. */
export const asOne = (changes: readonly OpChange[]): OpChange => {
  if (clashIn(changes) !== undefined) throw new Refused("overlap", { message: "These places are too close together to change at once. Change one with nth, then send the rest." });
  return {
    reach: changes.flatMap(({ reach }) => reach),
    splices: changes.flatMap(({ splices }) => splices),
    restyle: (edit) => { for (const { restyle } of changes) restyle?.(edit); },
    notices: changes.flatMap(({ notices }) => notices),
  };
};

/** Why changes cannot be made together: two of them change the same words or blocks. */
export const clashOf = (changes: readonly OpChange[]): ProseRefusal | undefined => {
  const clash = clashIn(changes);
  if (clash === undefined) return undefined;
  const [first, second] = clash;
  const message = `ops[${String(first)}] and ops[${String(second)}] change the same words or blocks. Make them one op, or send one after the other.`;
  return { ...new Refused("overlap", { message }).refusal, opIndex: second };
};

/** Applies changes of one document. What is inserted goes first, so that it stays beside what another change replaces. */
export const applied = (doc: Node, changes: readonly OpChange[]): Transform => {
  const edit = new Transform(doc);
  for (const { restyle } of changes) restyle?.(edit);
  const splices = changes.flatMap((change) => change.splices);
  for (const one of [...splices.filter(isInsert), ...splices.filter((other) => !isInsert(other))]) splice(edit, one);
  return edit;
};
