import type { ElementData, ElementText, SlideWords } from "../html/content.js";

/** The notes of a slide, each paragraph as the words of it. */
export interface Notes {
  notes: SlideWords[][];
}

/** What a live document of `WORDS` says: what a text holds, or the notes of a slide. */
export type WordsForm = ElementText | Notes;

/** The same, or a document of `DATA`. */
export type StoredWords = WordsForm | ElementData;

/** Whether an element holds something that is no text. */
export const isData = (stored: StoredWords): stored is ElementData => "csv" in stored || "svg" in stored;

const asData = ({ csv, svg }: Record<string, unknown>): ElementData | undefined => {
  if (typeof csv === "string") return { csv };
  return typeof svg === "string" ? { svg } : undefined;
};

/** The documents of `DATA`, by their ids. */
export const dataIn = (documents: ReadonlyMap<string, Record<string, unknown>>): Map<string, ElementData> =>
  new Map([...documents].flatMap(([id, document]): [string, ElementData][] => {
    const data = asData(document);
    return data === undefined ? [] : [[id, data]];
  }));

const FORMS: ReadonlySet<string> = new Set(["words", "items", "rows", "notes"]);

/** Whether an edit is one of `WORDS`. Who edits a deck makes no other. */
export const isWordsForm = (asked: unknown): asked is WordsForm => typeof asked === "object" && asked !== null && Object.keys(asked).some((name) => FORMS.has(name));
