import { diffArrays } from "diff";

const SEGMENTER = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** The letters of a text as a person sees them: an emoji of many code points is one, and so is a letter with its accents. */
export const lettersIn = (text: string): string[] => Array.from(SEGMENTER.segment(text), ({ segment }) => segment);

/** Letters that go, and those that come in their place: where they are in the letters before and after, and how many. */
export interface Hunk {
  was: number;
  gone: number;
  now: number;
  come: number;
}

const WORD = /^[\p{Script=Latin}\p{N}_]/u;

const SPACE = /^\s/u;

/** Whether a letter goes on with the word, or the spaces, that end with another one. Any other letter stands alone. */
const goesOn = (last: string, letter: string): boolean => [WORD, SPACE].some((kind) => kind.test(last) && kind.test(letter));

const wordsIn = (letters: readonly string[]): string[][] =>
  letters.reduce<string[][]>((words, letter) => {
    const word = words.at(-1);
    if (word !== undefined && goesOn(String(word.at(-1)), letter)) word.push(letter);
    else words.push([letter]);
    return words;
  }, []);

/** How many of two lists are the same at their start. */
export const sharedIn = <T>([one, other]: [readonly T[], readonly T[]], isSame: (one: T, other: T | undefined) => boolean): number => {
  const end = one.findIndex((each, at) => !isSame(each, other[at]));
  return end === -1 ? one.length : end;
};

const areOne = (one: string, other: string | undefined): boolean => one === other;

/** Without what both start or end with. */
export const trimmed =
  <T>([was, now]: [readonly T[], readonly T[]], isSame: (one: T, other: T | undefined) => boolean) =>
  (hunk: Hunk): Hunk => {
    const [gone, come] = [was.slice(hunk.was, hunk.was + hunk.gone), now.slice(hunk.now, hunk.now + hunk.come)];
    const start = sharedIn([gone, come], isSame);
    const end = sharedIn([gone.slice(start).toReversed(), come.slice(start).toReversed()], isSame);
    return { was: hunk.was + start, gone: hunk.gone - start - end, now: hunk.now + start, come: hunk.come - start - end };
  };

/** Adds letters that go or come right after others that do, or after some that stay. */
const added = (hunks: readonly Hunk[], hunk: Hunk): Hunk[] => {
  const last = hunks.at(-1);
  if (last === undefined || last.was + last.gone < hunk.was) return [...hunks, hunk];
  return [...hunks.slice(0, -1), { ...last, gone: last.gone + hunk.gone, come: last.come + hunk.come }];
};

/** What differs between two lists of letters, first to last: word by word, and of a word only the letters that differ. */
export const hunksBetween = (was: readonly string[], now: readonly string[]): Hunk[] => {
  let hunks: Hunk[] = [];
  let [wasAt, nowAt] = [0, 0];
  for (const { value, added: comes, removed: goes } of diffArrays(wordsIn(was), wordsIn(now), { comparator: (one, other) => one.join("") === other.join("") })) {
    const { length } = value.flat();
    const [gone, come] = [comes ? 0 : length, goes ? 0 : length];
    if (comes || goes) hunks = added(hunks, { was: wasAt, gone, now: nowAt, come });
    wasAt += gone;
    nowAt += come;
  }
  return hunks.map(trimmed([was, now], areOne));
};
