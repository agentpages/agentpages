import type { SlideWords } from "../content.js";
import { keyOf } from "../look/base.js";
import { pxOf } from "../look/environment.js";
import type { LookEntries } from "../look/look.js";
import { numberText } from "../values/amount.js";

/** Some words as they were written. */
export interface WordPiece {
  words: SlideWords;
  /** Whether each space and each new line in them counts. */
  isPre: boolean;
}

const BREAK = "\n";

const stripped = (piece: WordPiece | undefined): void => {
  if (piece !== undefined && !piece.isPre) piece.words.text = piece.words.text.replace(/ $/u, "");
};

const spacedText = ({ words: { text }, isPre }: WordPiece, isAfterSpace: boolean): string => {
  if (isPre) return text.replaceAll(/\r\n?/gu, BREAK);
  const single = text.replaceAll(/[ \t\n\r\f]+/gu, " ");
  return isAfterSpace ? single.replace(/^ /u, "") : single;
};

/** Space as a browser shows it: one between words, and none at the start and the end of a line. */
const collapsed = (pieces: readonly WordPiece[]): WordPiece[] => {
  const shown: WordPiece[] = [];
  let isAfterSpace = true;
  for (const piece of pieces) {
    const text = spacedText(piece, isAfterSpace);
    if (text === "") continue;
    if (text.startsWith(BREAK)) stripped(shown.at(-1));
    shown.push({ ...piece, words: { ...piece.words, text } });
    isAfterSpace = /[ \n]$/u.test(text) && !(piece.isPre && text.endsWith(" "));
  }
  stripped(shown.at(-1));
  return shown;
};

const looksOf = ({ words }: WordPiece): string => keyOf({ ...words, text: undefined, look: keyOf(words.look ?? {}) });

const isSpaced = ({ words: { look } }: WordPiece): boolean => look?.["margin-left"] !== undefined || look?.["margin-right"] !== undefined;

const withoutLastBreak = (pieces: WordPiece[]): WordPiece[] => {
  const last = pieces.at(-1);
  if (last?.words.text.endsWith(BREAK) === true) last.words.text = last.words.text.slice(0, -1);
  return pieces;
};

/** Words as they are shown, those of one look together. The last break shows nothing, so it is none. */
export const flowed = (pieces: readonly WordPiece[]): SlideWords[] => {
  const runs: WordPiece[] = [];
  for (const piece of withoutLastBreak(collapsed(pieces)).filter(({ words }) => words.text !== "")) {
    const last = runs.at(-1);
    if (last !== undefined && !isSpaced(last) && looksOf(last) === looksOf(piece)) last.words.text += piece.words.text;
    else runs.push(piece);
  }
  return runs.map(({ words }) => words);
};

const marginOf = (value: string | undefined): number => (value?.endsWith("px") === true ? pxOf(value) : 0);

const withMargin = (piece: WordPiece | undefined, { name, margin }: { name: "margin-left" | "margin-right"; margin: number }): void => {
  if (piece === undefined || margin === 0) return;
  const { look } = piece.words;
  piece.words.look = { ...look, [name]: `${numberText(marginOf(look?.[name]) + margin)}px` };
};

/** The space before and after an element is that of its first words and of its last. */
export const spaced = (pieces: WordPiece[], entries: LookEntries): WordPiece[] => {
  withMargin(pieces[0], { name: "margin-left", margin: marginOf(entries.get("margin-left")?.value) });
  withMargin(pieces.at(-1), { name: "margin-right", margin: marginOf(entries.get("margin-right")?.value) });
  return pieces;
};
