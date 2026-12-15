import { ATOM_LETTER } from "./schema.js";

/** What stands for a chip in text until it is named: private letters, which never come from a document. */
export const TOKEN = { open: "\uE000", separator: "\uE001", close: "\uE002" } as const;

/** A letter, or a whole chip that stands in text. */
const UNIT = new RegExp(`${TOKEN.open}[^${TOKEN.close}]*${TOKEN.close}|[\\s\\S]`, "gu");

export const oneLine = (text: string): string => text.replaceAll(ATOM_LETTER, "").replaceAll(/\s+/gu, " ").trim();

/** How many letters of a text a notice quotes. */
const QUOTED = 80;

/** At most so many letters of a text, on one line. */
export const cut = (text: string, length: number): string => {
  const letters = oneLine(text).match(UNIT) ?? [];
  return letters.length <= length ? letters.join("") : `${letters.slice(0, length).join("").trimEnd()}…`;
};

/** Some words of a text in quotation marks, as a notice quotes them. */
export const quoted = (text: string): string => `"${cut(text, QUOTED)}"`;
