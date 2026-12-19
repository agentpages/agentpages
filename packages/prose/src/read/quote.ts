import { lettersIn } from "../model/letters.js";
import { least, most } from "../model/numbers.js";
import { ATOM_LETTER } from "../model/schema.js";

/** Some letters of a text. */
export interface QuoteSpan {
  from: number;
  to: number;
}

/** Where a quote is in one of some texts. */
export interface QuotePlace extends QuoteSpan {
  /** Which of the texts. */
  at: number;
}

/** A text as whoever quotes it may see it, and which letter each of its own comes from. */
interface Folded {
  text: string;
  spans: QuoteSpan[];
}

const SAME: Record<string, string> = { "‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-", "…": "...", [ATOM_LETTER]: "" };

const foldedLetter = (letter: string): string => (/\s/u.test(letter) ? " " : (SAME[letter] ?? letter.toLowerCase()));

/** What some letters show in place of themselves, by where they are: the label of each chip. */
export type QuoteLabels = ReadonlyMap<number, string>;

/** Adds a letter as it folds, with the span it is of once for each unit of that. */
const added = (folded: Folded, { plain, span }: { plain: string; span: QuoteSpan }): void => {
  if (plain === " " && folded.text.endsWith(" ")) return;
  folded.text += plain;
  for (let unit = 0; unit < plain.length; unit += 1) folded.spans.push(span);
};

/** Without the difference between cases, between straight and curly quotes, and between one space and more. */
export const fold = (text: string, labels: QuoteLabels = new Map()): Folded => {
  const folded: Folded = { text: "", spans: [] };
  let at = 0;
  for (const letter of text) {
    const span = { from: at, to: at + letter.length };
    for (const shown of labels.get(at) ?? letter) added(folded, { plain: foldedLetter(shown), span });
    at = span.to;
  }
  return folded;
};

const placesOf = (words: string, text: string): number[] => {
  if (words === "") return [];
  const places: number[] = [];
  for (let at = text.indexOf(words); at !== -1; at = text.indexOf(words, at + words.length)) places.push(at);
  return places;
};

const exactly =
  (words: string) =>
  (text: string): QuoteSpan[] =>
    placesOf(words, text).map((from) => ({ from, to: from + words.length }));

const loosely = (quote: string, labelsAt?: (index: number) => QuoteLabels | undefined) => {
  const words = fold(quote).text.trim();
  return (text: string, index: number): QuoteSpan[] => {
    const folded = fold(text, labelsAt?.(index));
    return placesOf(words, folded.text).map((at) => {
      const spans = folded.spans.slice(at, at + words.length);
      return { from: least(spans.map(({ from }) => from)), to: most(spans.map(({ to }) => to)) };
    });
  };
};

const boundariesOf = (text: string): Set<number> => {
  const ends = new Set([0]);
  let at = 0;
  for (const letter of lettersIn(text)) {
    at += letter.length;
    ends.add(at);
  }
  return ends;
};

const spansIn = (texts: readonly string[], finds: (text: string, at: number) => QuoteSpan[]): QuotePlace[] =>
  texts.flatMap((text, at) => {
    const ends = boundariesOf(text);
    return finds(text, at)
      .filter(({ from, to }) => ends.has(from) && ends.has(to))
      .map(({ from, to }) => ({ at, from, to }));
  });

/** Where a quote is, but for case, spaces and quotation marks. */
export const looseIn = (texts: readonly string[], quote: string): QuotePlace[] => spansIn(texts, loosely(quote));

const WITHIN_A_WORD = /[\p{L}\p{N}_]{2}/u;

/** Whether a place starts and ends no word in its middle. */
const isWholeIn =
  (texts: readonly string[]) =>
  ({ at, from, to }: QuotePlace): boolean =>
    [from, to].every((end) => !WITHIN_A_WORD.test((texts[at] ?? "").slice(Math.max(0, end - 1), end + 1)));

/** Where a quote is: as it is, or else but for case, spaces and quotation marks. Whole words win from parts of words. */
export const quoteIn = (texts: readonly string[], quote: string): QuotePlace[] => {
  const [exact, loose, isWhole] = [spansIn(texts, exactly(quote)), looseIn(texts, quote), isWholeIn(texts)];
  return [exact.filter(isWhole), loose.filter(isWhole), exact, loose].find((places) => places.length > 0) ?? [];
};

/** Where a quote is once each chip reads as its label, but for case, spaces and quotation marks, whole words only. */
export const labelledIn = (texts: readonly string[], { quote, labels }: { quote: string; labels: readonly QuoteLabels[] }): QuotePlace[] =>
  spansIn(texts, loosely(quote, (at) => labels[at])).filter(isWholeIn(texts));

const wordsSet = (text: string): Set<string> => new Set(fold(text).text.split(/[^\p{L}\p{N}]/u).filter((word) => word !== ""));

/** Which texts are most like a quote, if any has half of its words. At most two. */
export const likestIn = (texts: readonly string[], quote: string): number[] => {
  const words = [...wordsSet(quote)];
  const shared = texts.map((text) => words.filter((word) => wordsSet(text).has(word)).length);
  const best = most(shared);
  return best * 2 < words.length || best === 0 ? [] : [...shared.keys()].filter((at) => shared[at] === best).slice(0, 2);
};
