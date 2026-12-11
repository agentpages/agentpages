import { FOOTNOTE_LETTER } from "./schema.js";

export const oneLine = (text: string): string => text.replaceAll(FOOTNOTE_LETTER, "").replaceAll(/\s+/gu, " ").trim();

/** At most so many letters of a text, on one line. */
export const cut = (text: string, length: number): string => {
  const letters = Array.from(oneLine(text));
  return letters.length <= length ? letters.join("") : `${letters.slice(0, length).join("").trimEnd()}…`;
};
