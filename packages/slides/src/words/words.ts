import type { ElementContent } from "@agentpages/deck";
import type { JsonSchema } from "@agentpages/protocol";
import { toJsonSchema } from "@valibot/to-json-schema";
import * as v from "valibot";
import { SlideWordsSchema } from "./schema.js";

/** The collection of what the elements of slides hold, with a document for each slide, until the model of slides has it. */
export const WORDS = "words";

/** What the elements of a slide hold, by their ids. */
export type Contents = ReadonlyMap<string, ElementContent>;

export const NO_WORDS: Contents = new Map();

/** What the document of a slide in `WORDS` holds. One that the schema of the type does not allow holds nothing. */
export const contentsIn = (data: Record<string, unknown>): Contents => {
  const read = v.safeParse(SlideWordsSchema, data);
  return read.success ? new Map(Object.entries(read.output.contents)) : NO_WORDS;
};

/** The schema of `WORDS`. */
export const wordsSchema = (): JsonSchema => ({ ...toJsonSchema(SlideWordsSchema, { typeMode: "input" }) });
