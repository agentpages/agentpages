import { Fragment, type Node } from "prosemirror-model";
import { hunksBetween } from "../model/hunks.js";
import { isAtom, lettersOf } from "../model/places.js";
import type { LetterRange, Splice } from "./change.js";

/** Letters in the style of those they replace, or else of those before them. Atoms stay. */
export const typed = (doc: Node, { from, to, text }: LetterRange & { text: string }): Splice => {
  const gone = doc.slice(from, to).content.content;
  const marks = gone[0]?.marks ?? doc.resolve(from).marks();
  const letters = lettersOf(text, marks);
  return { from, to, content: Fragment.from([...letters, ...gone.filter(isAtom)]) };
};

/** Makes the words in a range others, letter by letter where they differ. */
export const reworded = (doc: Node, { from, to, text }: LetterRange & { text: string }): Splice[] =>
  hunksBetween(doc.textBetween(from, to), text).map(({ at, gone, come }) =>
    typed(doc, { from: from + at, to: from + at + gone.length, text: come }),
  );
