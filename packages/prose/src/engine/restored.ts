import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { type Again, idOf, type Letter, lettersAt, onceEach, rootOf, tagAt } from "../model/again.js";
import { type Run, runsIn } from "../model/flat.js";
import { documentIn, textOf } from "./fold.js";
import { written } from "./write.js";

const lengthOf = ({ ops }: Run): number => ops.reduce((sum, { insert }) => sum + String(insert).length, 0);

/** The runs of a text that have a marker, by the id of their block. */
const byId = (text: Y.Text): Map<unknown, Run> => new Map(runsIn(text).flatMap((run) => (run.marker === null ? [] : [[run.marker.get("id"), run]])));

const isSame = (one: Letter, other: Letter): boolean => idOf(one).client === idOf(other).client && idOf(one).clock === idOf(other).clock;

/**
 * The letters a restore wrote again: in a block that the earlier text has, each letter that is not the one at its place
 * there stands for it. A block is restored letter for letter.
 */
const restoredIn = (now: Y.Text, earlier: Y.Text): Again[] => {
  const [was, is, before] = [lettersAt(earlier), lettersAt(now), byId(earlier)];
  return runsIn(now).flatMap((run) => {
    const old = run.marker === null ? undefined : before.get(run.marker.get("id"));
    if (old === undefined) return [];
    return Array.from({ length: lengthOf(run) }, (_, offset): Again[] => {
      const [past, present] = [was.get(old.start + offset), is.get(run.start + offset)];
      return past === undefined || present === undefined || isSame(past, present) ? [] : [{ at: run.start + offset, now: idOf(present), root: rootOf(past) }];
    }).flat();
  });
};

/** Makes a document what an earlier one was, says of the letters it writes again which they are, and leaves one of each. */
export const restoreWritten = (yjs: Y.Doc, [now, past]: [Node, Y.Doc]): void => {
  written(yjs, [now, documentIn(past)]);
  tagAt(textOf(yjs), restoredIn(textOf(yjs), textOf(past)));
  onceEach(textOf(yjs));
};
