import { diffWordsWithSpace } from "diff";
import { Fragment, type Node } from "prosemirror-model";
import { lettersOf } from "../model/places.js";
import { schema } from "../model/schema.js";
import type { LetterRange, Splice } from "./change.js";

/** Letters that go, and those that come in their place. */
interface Hunk {
  at: number;
  gone: string;
  come: string;
}

/** Puts letters in the place of those that go right before them, or else between two that stay. */
const added = (hunks: Hunk[], { at, come }: { at: number; come: string }): Hunk[] => {
  const last = hunks.at(-1);
  return last !== undefined && last.at + last.gone.length === at ? [...hunks.slice(0, -1), { ...last, come }] : [...hunks, { at, gone: "", come }];
};

const hunksOf = (was: string, now: string): Hunk[] => {
  let hunks: Hunk[] = [];
  let at = 0;
  for (const change of diffWordsWithSpace(was, now)) {
    if (change.removed) hunks.push({ at, gone: change.value, come: "" });
    if (change.added) hunks = added(hunks, { at, come: change.value });
    else at += change.value.length;
  }
  return hunks;
};

const sharedStart = (one: string[], other: string[]): string[] => {
  const end = one.findIndex((letter, at) => letter !== other[at]);
  return end === -1 ? one : one.slice(0, end);
};

/** Without the letters that both start or end with. */
const trimmed = ({ at, gone, come }: Hunk): Hunk => {
  const start = sharedStart(Array.from(gone), Array.from(come)).join("").length;
  const [goneRest, comeRest] = [gone.slice(start), come.slice(start)];
  const end = sharedStart(Array.from(goneRest).toReversed(), Array.from(comeRest).toReversed()).join("").length;
  return { at: at + start, gone: goneRest.slice(0, goneRest.length - end), come: comeRest.slice(0, comeRest.length - end) };
};

/** The letters that differ between two texts, first to last. */
export const hunksBetween = (was: string, now: string): Hunk[] => hunksOf(was, now).map(trimmed);

const isNumber = ({ marks }: Node): boolean => schema.marks.footnote.isInSet(marks) !== undefined;

/** Letters in the style of those they replace, or else of those before them. The numbers of footnotes stay. */
export const typed = (doc: Node, { from, to, text }: LetterRange & { text: string }): Splice => {
  const gone = doc.slice(from, to).content.content;
  const marks = gone[0]?.marks ?? doc.resolve(from).marks();
  const letters = lettersOf(text, schema.marks.footnote.removeFromSet(marks));
  return { from, to, content: Fragment.from([...letters, ...gone.filter(isNumber)]) };
};

/** Makes the words in a range others, letter by letter where they differ. */
export const reworded = (doc: Node, { from, to, text }: LetterRange & { text: string }): Splice[] =>
  hunksBetween(doc.textBetween(from, to), text).map(({ at, gone, come }) =>
    typed(doc, { from: from + at, to: from + at + gone.length, text: come }),
  );
