import * as v from "valibot";
import { MIME_TYPE_PATTERN } from "./patterns.js";
import { IdSchema, type Raw, told, UuidSchema } from "./schemas.js";

export const OpIdSchema: Raw<string> = told(UuidSchema, "a UUID in lowercase, a new one for each change, such as {uuid}");

export const PageIdSchema: Raw<string> = told(UuidSchema, "a UUID in lowercase: the pageId of a page as pages_list returns it");

/** The id of something that is there. `words` name it and the tool that lists it. */
export const idOf = (words: string): Raw<string> => told(IdSchema, `${words}: 1 to 128 letters, digits, _ or -`);

/** A `mimeType` in the input of a tool. */
export const MimeTypeSchema: Raw<string> = told(v.pipe(v.string(), v.check((type) => MIME_TYPE_PATTERN.test(type))), 'a MIME type, such as "image/png"');

/**
 * The params of a view method as a Store tool takes them: one object of the method's entries and `pageId`, so that
 * its JSON Schema is a single object, as an MCP `inputSchema` must be.
 */
export const ofPage = <Entries extends v.ObjectEntries>(
  entries: Entries,
): v.ObjectSchema<Entries & { pageId: Raw<string> }, undefined> => v.object({ ...entries, pageId: PageIdSchema });
