import { hunksBetween, lettersIn } from "@agentpages/prose";
import type { SlideWords } from "../../html/content.js";

/** Some letters of words. */
export interface WordRange {
  from: number;
  to: number;
}

export const plainText = (words: readonly SlideWords[]): string => words.map(({ text }) => text).join("");

/** The runs of some letters, each with the look it has. */
export const runsOf = (words: readonly SlideWords[], { from, to }: WordRange): SlideWords[] => {
  let start = 0;
  return words.flatMap((run) => {
    const at = start;
    start += run.text.length;
    const text = run.text.slice(Math.max(0, from - at), Math.max(0, to - at));
    return text === "" ? [] : [{ ...run, text }];
  });
};

/** Words with others in the place of some letters. */
export const spliced = (words: readonly SlideWords[], { from, to, instead }: WordRange & { instead: readonly SlideWords[] }): SlideWords[] => [
  ...runsOf(words, { from: 0, to: from }),
  ...instead,
  ...runsOf(words, { from: to, to: Infinity }),
].filter(({ text }) => text !== "");

/** A text in the look of the letters that it takes the place of, or else of the one before it, or of the first. */
export const lookedLike = (words: readonly SlideWords[], { from, to, text }: WordRange & { text: string }): SlideWords => {
  const [like] = [...runsOf(words, { from, to }), ...runsOf(words, { from: from - 1, to: from }), ...words];
  return { ...like, text };
};

/** Makes some letters others, and changes only those that differ. */
export const reworded = (words: readonly SlideWords[], { from, to, text }: WordRange & { text: string }): SlideWords[] => {
  const [was, now] = [lettersIn(plainText(words).slice(from, to)), lettersIn(text)];
  const at = (letter: number): number => from + was.slice(0, letter).join("").length;
  return hunksBetween(was, now).reduceRight((changed, hunk) => {
    const gone = { from: at(hunk.was), to: at(hunk.was + hunk.gone) };
    return spliced(changed, { ...gone, instead: [lookedLike(changed, { ...gone, text: now.slice(hunk.now, hunk.now + hunk.come).join("") })] });
  }, [...words]);
};
