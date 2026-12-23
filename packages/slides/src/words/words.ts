import type { ElementContent } from "@agentpages/deck";
import * as v from "valibot";
import { ElementContentSchema } from "./schema.js";

/** What some elements hold, by their ids. */
export type Contents = ReadonlyMap<string, ElementContent>;

/** What something from elsewhere, as a clipboard, says that an element holds. Nothing when no element can hold it. */
export const contentIn = (data: unknown): ElementContent | undefined => {
  const read = v.safeParse(ElementContentSchema, data);
  return read.success ? read.output : undefined;
};
