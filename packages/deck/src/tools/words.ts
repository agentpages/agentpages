import type { ElementContent, SlideWords } from "../html/content.js";
import type { SlideElement } from "../elements/elements.js";

/** The collection of what the elements of slides hold, with a document for each slide, until the model of slides has it. */
export const WORDS = "words";

/** The document of a slide in `WORDS`. */
interface StoredWords {
  contents: Record<string, ElementContent>;
  notes: SlideWords[][];
}

/** What the elements of a slide hold, by their ids, and its notes. */
export interface HeldWords {
  contents: ReadonlyMap<string, ElementContent>;
  notes: SlideWords[][];
}

export const NO_WORDS: HeldWords = { contents: new Map(), notes: [] };

/** Whether a document is one of `WORDS`, whose schema a Store checked when it was put. */
const isStored = (data: object): data is StoredWords => "contents" in data && "notes" in data;

export const wordsIn = (data: Record<string, unknown> | undefined): HeldWords =>
  data !== undefined && isStored(data) ? { contents: new Map(Object.entries(data.contents)), notes: data.notes } : NO_WORDS;

export const storedWords = ({ contents, notes }: HeldWords): Record<string, unknown> => ({ contents: Object.fromEntries(contents), notes });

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
