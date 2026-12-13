import type { ElementContent, SlideWords } from "../html/content.js";
import type { SlideElement } from "../elements/elements.js";

/** The collection of what the elements of slides hold, until the model of slides has it. */
export const WORDS = "words";

/** The notes of a slide, each paragraph as the words of it. */
export interface Notes {
  notes: SlideWords[][];
}

/** A document of `WORDS`: what the element with its id holds, or the notes of the slide with its id. */
export type StoredWords = ElementContent | Notes;

/** What the elements of a slide hold, by their ids, and its notes. */
export interface HeldWords extends Notes {
  contents: ReadonlyMap<string, ElementContent>;
}

const NO_NOTES: Notes = { notes: [] };

const FORMS: ReadonlySet<string> = new Set(["words", "items", "rows", "csv", "svg", "notes"]);

/** Whether a document is one of `WORDS`, whose schema a Store checked when it was put. */
const isStored = (data: object): data is StoredWords => Object.keys(data).some((name) => FORMS.has(name));

/** The documents of `WORDS` as a Store has them, by their ids. */
export const storedIn = (documents: ReadonlyMap<string, object>): Map<string, StoredWords> =>
  new Map([...documents].flatMap(([id, data]): [string, StoredWords][] => (isStored(data) ? [[id, data]] : [])));

const isNotes = (stored: StoredWords): stored is Notes => "notes" in stored;

const idsIn = (elements: readonly SlideElement[]): string[] => elements.flatMap(({ id, children }) => [id, ...idsIn(children)]);

/** What the documents of `WORDS` say of a slide. */
export const wordsOn = (stored: ReadonlyMap<string, StoredWords>, { id: slide, elements }: { id: string; elements: readonly SlideElement[] }): HeldWords => {
  const noted = stored.get(slide) ?? NO_NOTES;
  const held = idsIn(elements).flatMap((id): [string, ElementContent][] => {
    const content = stored.get(id);
    return content === undefined || isNotes(content) ? [] : [[id, content]];
  });
  return { contents: new Map(held), notes: (isNotes(noted) ? noted : NO_NOTES).notes };
};

/** The documents of `WORDS` that make a slide hold some words, by their ids: those that are not so already. */
export const wordsToStore = (stored: ReadonlyMap<string, StoredWords>, { id, words: { contents, notes } }: { id: string; words: HeldWords }): [string, StoredWords][] =>
  [...contents, [id, { notes }] satisfies [string, StoredWords]].filter(([one, now]) => JSON.stringify(stored.get(one) ?? NO_NOTES) !== JSON.stringify(now));

const plain = (words: readonly SlideWords[]): string => words.map(({ text }) => text).join("");

const TEXT_OF_DRAWING = />([^<>]+)</gu;

const textsIn = (content: ElementContent): string[] => {
  if ("words" in content) return [plain(content.words)];
  if ("items" in content) return content.items.map(({ words }) => plain(words));
  if ("rows" in content) return content.rows.flat().map(({ words }) => plain(words));
  return "csv" in content ? content.csv.split("\n") : [...content.svg.matchAll(TEXT_OF_DRAWING)].map(([, text = ""]) => text);
};

const collapsed = (texts: readonly string[]): string => texts.map((text) => text.replaceAll(/\s+/gu, " ").trim()).filter((text) => text !== "").join(" ");

/** The words of an element without what is in it, in one line. */
export const textOf = ({ contents }: HeldWords, { id, attributes: { title = "", alt = "" } }: SlideElement): string => {
  const content = contents.get(id);
  return collapsed([title, ...(content === undefined ? [alt] : textsIn(content))]);
};

/** The notes of a slide in one line. */
export const notesText = ({ notes }: HeldWords): string => collapsed(notes.map(plain));
