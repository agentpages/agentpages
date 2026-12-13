import * as v from "valibot";
import { OpIdSchema, PageIdSchema } from "../common/inputs.js";
import { QUOTE_PATTERN, SOURCE_PATTERN } from "../common/patterns.js";
import {
  CountSchema,
  DescriptionSchema,
  EmptySchema,
  IdSchema,
  JsonObjectSchema,
  NameSchema,
  type Optional,
  pagingEntries,
  type Raw,
  TimestampSchema,
  told,
  UuidSchema,
} from "../common/schemas.js";
import type { Empty } from "../common/types.js";
import type { PagesTools } from "./tools.js";
import type { McpUiCsp, McpUiPermissions, NewContent, PageContent, PageInfo } from "./types.js";

const AccessSchema: Raw<PageInfo["access"]> = v.picklist(["private", "link-read", "link-write"]);

export const PageInfoSchema: Raw<PageInfo> = v.object({
  pageId: UuidSchema,
  title: NameSchema,
  description: v.exactOptional(DescriptionSchema),
  version: CountSchema,
  access: AccessSchema,
  url: v.string(),
  updatedAt: TimestampSchema,
});

const OriginSchema: Raw<string> = told(v.pipe(v.string(), v.check((source) => SOURCE_PATTERN.test(source))), 'an origin with no path, such as "https://cdn.example" or "https://*.example"');

type Entries<T> = { [K in keyof T]-?: Optional<NonNullable<T[K]>> };

const cspOf = (source: Raw<string>): Entries<McpUiCsp> => {
  const sources = v.exactOptional(v.array(source));
  return { connectDomains: sources, resourceDomains: sources, frameDomains: sources, baseUriDomains: sources };
};

const AskedSchema: Raw<Empty> = told(v.object({}), "an empty object, {}, to ask for it");

const permissionsOf = (asked: Raw<Empty>): Entries<McpUiPermissions> => {
  const grant = v.exactOptional(asked);
  return { camera: grant, microphone: grant, geolocation: grant, clipboardWrite: grant, fullscreen: grant };
};

type HtmlEntries = { html: Raw<string>; csp: Optional<McpUiCsp>; permissions: Optional<McpUiPermissions> };

export const htmlEntries: HtmlEntries = {
  html: v.string(),
  csp: v.exactOptional(v.pipe(JsonObjectSchema, v.object(cspOf(v.string())))),
  permissions: v.exactOptional(v.pipe(JsonObjectSchema, v.object(permissionsOf(EmptySchema)))),
};

/** The html of a new version, which is never blank. */
export const newHtmlEntries: HtmlEntries = {
  html: told(v.pipe(v.string(), v.regex(QUOTE_PATTERN)), "a whole HTML document, as text"),
  csp: v.exactOptional(v.object(cspOf(OriginSchema))),
  permissions: v.exactOptional(v.object(permissionsOf(AskedSchema))),
};

export const PageContentSchema: Raw<PageContent> = v.variant("kind", [
  v.object({ kind: v.literal("html"), ...htmlEntries }),
  v.object({ kind: v.literal("type"), typeId: IdSchema, typeVersion: CountSchema }),
]);

const NewContentSchema: Raw<NewContent> = v.variant("kind", [
  v.object({ kind: v.literal("html"), ...newHtmlEntries }),
  v.object({ kind: v.literal("type"), typeId: IdSchema, typeVersion: v.exactOptional(CountSchema) }),
]);

const pageOp = { opId: OpIdSchema, pageId: PageIdSchema };

const NewPageIdSchema: Raw<string> = told(UuidSchema, "a UUID in lowercase: the pageId of your page, or for a new page one that you make up, such as {uuid}");

export const PAGES_TOOL_PARAMS: { readonly [T in keyof PagesTools]: Raw<PagesTools[T]["params"]> } = {
  pages_publish: v.object({
    ...pageOp,
    pageId: NewPageIdSchema,
    baseVersion: told(CountSchema, "a whole number: 0 for a new page, or the version you read of the page"),
    title: NameSchema,
    description: v.exactOptional(DescriptionSchema),
    content: NewContentSchema,
  }),
  pages_get: v.object({ pageId: PageIdSchema, version: v.exactOptional(CountSchema) }),
  pages_list: v.object(pagingEntries),
  pages_versions: v.object({ pageId: PageIdSchema, ...pagingEntries }),
  pages_set_access: v.object({ ...pageOp, access: AccessSchema }),
  pages_delete: v.object(pageOp),
};
