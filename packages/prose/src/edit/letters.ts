import { Fragment, type Node } from "prosemirror-model";
import { hunksBetween, lettersIn } from "../model/letters.js";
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
export const reworded = (doc: Node, { from, to, text }: LetterRange & { text: string }): Splice[] => {
  const [was, now] = [lettersIn(doc.textBetween(from, to)), lettersIn(text)];
  const posOf = (letter: number): number => from + was.slice(0, letter).join("").length;
  return hunksBetween(was, now).map((hunk) =>
    typed(doc, { from: posOf(hunk.was), to: posOf(hunk.was + hunk.gone), text: now.slice(hunk.now, hunk.now + hunk.come).join("") }),
  );
};
