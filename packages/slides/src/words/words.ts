import { type ElementContent, type StoredWords, WORDS } from "@agentpages/deck";
import type { JsonSchema, Op } from "@agentpages/protocol";
import { toJsonSchema } from "@valibot/to-json-schema";
import * as v from "valibot";
import { StoredWordsSchema } from "./schema.js";

/** What some elements hold, by their ids. */
export type Contents = ReadonlyMap<string, ElementContent>;

/** What a document of `WORDS` holds. One that is no such document holds nothing. */
export const storedIn = (data: unknown): StoredWords | undefined => {
  const read = v.safeParse(StoredWordsSchema, data);
  return read.success ? read.output : undefined;
};

/** An op that writes a document of `WORDS`. */
export const wordsOp = (id: string, words: StoredWords): Op => ({ op: "put", collection: WORDS, id, data: { ...words } });

/** The schema of `WORDS`. JSON Schema has no pattern with flags, so the view checks those. */
export const wordsSchema = (): JsonSchema => ({ ...toJsonSchema(StoredWordsSchema, { typeMode: "input", target: "draft-2020-12", ignoreActions: ["regex"] }) });
