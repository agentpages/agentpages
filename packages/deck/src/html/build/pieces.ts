import type { SlideWords } from "../content.js";
import { keyOf } from "../look/base.js";

/** Some words as they were written. */
export interface Piece extends SlideWords {
  /** Whether each space and each new line in them counts. */
  isPre: boolean;
}

const BREAK = "\n";

const stripped = (piece: Piece | undefined): void => {
  if (piece !== undefined && !piece.isPre) piece.text = piece.text.replace(/ $/u, "");
};

const spacedText = ({ text, isPre }: Piece, isAfterSpace: boolean): string => {
  if (isPre) return text.replaceAll(/\r\n?/gu, BREAK);
  const single = text.replaceAll(/[ \t\n\r\f]+/gu, " ");
  return isAfterSpace ? single.replace(/^ /u, "") : single;
};

/** Space as a browser shows it: one between words, and none at the start and the end of a line. */
const collapsed = (pieces: readonly Piece[]): Piece[] => {
  const shown: Piece[] = [];
  let isAfterSpace = true;
  for (const piece of pieces) {
    const text = spacedText(piece, isAfterSpace);
    if (text === "") continue;
    if (text.startsWith(BREAK)) stripped(shown.at(-1));
    shown.push({ ...piece, text });
    isAfterSpace = /[ \n]$/u.test(text) && !(piece.isPre && text.endsWith(" "));
  }
  stripped(shown.at(-1));
  return shown;
};

const looksOf = ({ look = {}, text: _, isPre: __, ...marks }: Piece): string => `${keyOf(marks)} ${keyOf(look)}`;

const isSpaced = ({ look }: SlideWords): boolean => look?.["margin-left"] !== undefined || look?.["margin-right"] !== undefined;

const withoutLastBreak = (pieces: Piece[]): Piece[] => {
  const last = pieces.at(-1);
  if (last?.text.endsWith(BREAK) === true) last.text = last.text.slice(0, -1);
  return pieces;
};

/** Words as they are shown, those of one look together. The last break shows nothing, so it is none. */
export const flowed = (pieces: readonly Piece[]): SlideWords[] => {
  const runs: Piece[] = [];
  for (const piece of withoutLastBreak(collapsed(pieces)).filter(({ text }) => text !== "")) {
    const last = runs.at(-1);
    if (last !== undefined && !isSpaced(last) && looksOf(last) === looksOf(piece)) last.text += piece.text;
    else runs.push(piece);
  }
  return runs.map(({ isPre: _, ...words }) => words);
};
