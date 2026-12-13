import type { ElementContent, SlideWords } from "@agentpages/deck";
import type { JsonSchema } from "@agentpages/protocol";
import { toJsonSchema } from "@valibot/to-json-schema";
import * as v from "valibot";
import { SlideWordsSchema } from "./schema.js";

/** What the elements of a slide hold, by their ids. */
export type Contents = ReadonlyMap<string, ElementContent>;

/** What the model does not have of a slide yet: what its elements hold, and the paragraphs of its notes. */
export interface SlideText {
  contents: Contents;
  notes: readonly SlideWords[][];
}

export const NO_TEXT: SlideText = { contents: new Map(), notes: [] };

/** What the document of a slide in `WORDS` holds. One that is no such document holds nothing. */
export const textIn = (data: Record<string, unknown>): SlideText => {
  const read = v.safeParse(SlideWordsSchema, data);
  return read.success ? { contents: new Map(Object.entries(read.output.contents)), notes: read.output.notes } : NO_TEXT;
};

/** The schema of `WORDS`. JSON Schema has no pattern with flags, so the view checks those. */
export const wordsSchema = (): JsonSchema => ({ ...toJsonSchema(SlideWordsSchema, { typeMode: "input", target: "draft-2020-12", ignoreActions: ["regex"] }) });
