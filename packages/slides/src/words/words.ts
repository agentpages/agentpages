import type { ElementContent } from "@agentpages/deck";
import type { JsonSchema, Op } from "@agentpages/protocol";
import { toJsonSchema } from "@valibot/to-json-schema";
import * as v from "valibot";
import { type WordsDocument, SlideWordsSchema } from "./schema.js";

/** The collection of what the elements of slides hold, with a document for each slide, until the model of slides has it. */
export const WORDS = "words";

/** What the elements of a slide hold, by their ids. */
export type Contents = ReadonlyMap<string, ElementContent>;

/** What a slide has in `WORDS`. */
export interface WordsOfSlide {
  contents: Contents;
  notes: WordsDocument["notes"];
}

/** What is added to a slide. */
export type NewWords = Pick<WordsOfSlide, "contents"> & Partial<WordsOfSlide>;

export const EMPTY_WORDS: WordsOfSlide = { contents: new Map(), notes: [] };

/** What the document of a slide in `WORDS` holds. One that is no such document holds nothing. */
export const wordsIn = (data: Record<string, unknown>): WordsOfSlide => {
  const read = v.safeParse(SlideWordsSchema, data);
  return read.success ? { contents: new Map(Object.entries(read.output.contents)), notes: read.output.notes } : EMPTY_WORDS;
};

/** An op that writes what a slide has in `WORDS`. */
export const wordsOp = (id: string, { contents, notes }: WordsOfSlide): Op => ({ op: "put", collection: WORDS, id, data: { contents: Object.fromEntries(contents), notes } });

/** The schema of `WORDS`. JSON Schema has no pattern with flags, so the view checks those. */
export const wordsSchema = (): JsonSchema => ({ ...toJsonSchema(SlideWordsSchema, { typeMode: "input", target: "draft-2020-12", ignoreActions: ["regex"] }) });
