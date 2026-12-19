import { ID_PATTERN } from "@agentpages/protocol";
import type { ElementData, ElementText, SlideWords } from "../html/content.js";
import { isRecord } from "../properties/attributes.js";
import { styleFault } from "../properties/style-fault.js";

/** The deepest an item can be. */
export const MAX_DEPTH = 8;

/** The notes of a slide, each paragraph as the words of it. */
export interface SlideNotes {
  notes: SlideWords[][];
}

/** What a live document of `WORDS` says: what a text holds, or the notes of a slide. */
export type WordsForm = ElementText | SlideNotes;

/** The same, or a document of `DATA`. */
export type StoredWords = WordsForm | ElementData;

/** Whether an element holds something that is no text. */
export const isData = (stored: StoredWords): stored is ElementData => "csv" in stored || "svg" in stored;

const asData = (document: Record<string, unknown>): ElementData | undefined => {
  if (Object.keys(document).length !== 1) return undefined;
  const { csv, svg } = document;
  if (typeof csv === "string") return { csv };
  return typeof svg === "string" ? { svg } : undefined;
};

/** The documents of `DATA`, by their ids. */
export const dataIn = (documents: ReadonlyMap<string, Record<string, unknown>>): Map<string, ElementData> =>
  new Map([...documents].flatMap(([id, document]): [string, ElementData][] => {
    const data = asData(document);
    return data === undefined ? [] : [[id, data]];
  }));

const isOptional = (value: unknown, fits: (one: unknown) => boolean): boolean => value === undefined || fits(value);

const isString = (value: unknown): boolean => typeof value === "string";

const isFlag = (value: unknown): boolean => value === true;

const isScript = (value: unknown): boolean => value === "super" || value === "sub";

const isSpan = (value: unknown): boolean => typeof value === "number" && Number.isInteger(value) && value >= 1;

const isDepth = (value: unknown): boolean => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_DEPTH;

const isStyle = (value: unknown): boolean => isRecord(value) && Object.entries(value).every(([name, one]) => styleFault(name, one) === undefined);

const isClass = (value: unknown): boolean => typeof value === "string" && ID_PATTERN.test(value);

const FLAGS = ["bold", "italic", "underline", "strike", "code"] as const;

const isRunMarks = (value: Record<string, unknown>): boolean =>
  FLAGS.every((name) => isOptional(value[name], isFlag)) &&
  isOptional(value.script, isScript) &&
  isOptional(value.href, isString) &&
  isOptional(value.look, isStyle);

const isRun = (value: unknown): boolean => isRecord(value) && typeof value.text === "string" && value.text.length > 0 && isRunMarks(value);

const isRuns = (value: unknown): boolean => Array.isArray(value) && value.every(isRun);

const isItem = (value: unknown): boolean =>
  isRecord(value) && isDepth(value.depth) && typeof value.ordered === "boolean" && isRuns(value.words) && isOptional(value.look, isStyle);

const isCellSpans = (value: Record<string, unknown>): boolean =>
  typeof value.header === "boolean" && isOptional(value.colspan, isSpan) && isOptional(value.rowspan, isSpan);

const isCell = (value: unknown): boolean =>
  isRecord(value) &&
  isCellSpans(value) &&
  Array.isArray(value.classes) &&
  value.classes.every(isClass) &&
  isStyle(value.style) &&
  isRuns(value.words);

const FORMS = new Map<string, (value: unknown) => boolean>([
  ["words", isRuns],
  ["items", (value) => Array.isArray(value) && value.every(isItem)],
  ["rows", (value) => Array.isArray(value) && value.every((row) => Array.isArray(row) && row.every(isCell))],
  ["notes", (value) => Array.isArray(value) && value.every(isRuns)],
]);

/** Whether an edit is one of `WORDS`. */
export const isWordsForm = (asked: unknown): asked is WordsForm => {
  if (!isRecord(asked)) return false;
  const keys = Object.keys(asked);
  const check = keys.length === 1 ? FORMS.get(keys[0] ?? "") : undefined;
  return check !== undefined && check(asked[keys[0] ?? ""]);
};
