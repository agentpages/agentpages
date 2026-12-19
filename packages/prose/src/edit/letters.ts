import { Fragment, type Node } from "prosemirror-model";
import { rewordingsOf } from "../model/letters.js";
import { isAtom, lettersOf } from "../model/places.js";
import type { LetterRange, Splice } from "./change.js";
import { threadsAcross } from "./threads.js";

/** Letters in the style of those they replace, or else of those before them, on the threads that they come into. Atoms stay. */
export const typed = (doc: Node, { from, to, text }: LetterRange & { text: string }): Splice => {
  const gone = doc.slice(from, to).content.content;
  const marks = (gone[0]?.marks ?? doc.resolve(from).marks()).filter(({ type }) => type.name !== "comment");
  const letters = lettersOf(text, [...marks, ...threadsAcross(doc, { from, to })]);
  return { from, to, content: Fragment.from([...letters, ...gone.filter(isAtom)]) };
};

/** Makes the words in a range others, letter by letter where they differ. */
export const reworded = (doc: Node, { from, to, text }: LetterRange & { text: string }): Splice[] =>
  rewordingsOf(doc.textBetween(from, to), text).map(({ at, gone, come }) => typed(doc, { from: from + at, to: from + at + gone.length, text: come }));
