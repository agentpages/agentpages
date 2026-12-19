import * as v from "valibot";
import { idOf, MimeTypeSchema, OpIdSchema } from "../common/inputs.js";
import { ID_PATTERN } from "../common/patterns.js";
import {
  BodySchema,
  CountSchema,
  DescriptionSchema,
  IdSchema,
  JsonObjectSchema,
  mapOf,
  NameSchema,
  pagingEntries,
  type Raw,
  TimestampSchema,
  told,
} from "../common/schemas.js";
import { sealed } from "../common/seal.js";
import type { Schema } from "../common/validate.js";
import { htmlEntries, newHtmlEntries } from "../pages/schemas.js";
import { PDF_FORMAT, PNG_FORMAT } from "./constants.js";
import type { TypesTools } from "./tools.js";
import type { TypeContent, TypeGuides, TypeInfo } from "./types.js";

type Collection = TypeInfo["collections"][string];

const LiveSchema: Raw<Collection> = v.object({ live: v.string() });

const DataSchema: Raw<Collection> = v.object({ schema: JsonObjectSchema });

const exportsOf = (mimeType: Raw<string>): Raw<TypeInfo["exports"]> =>
  mapOf({
    key: told(v.pipe(v.string(), v.regex(ID_PATTERN), v.notValues([PDF_FORMAT, PNG_FORMAT])), `1 to 128 letters, digits, _ or -, and not "${PDF_FORMAT}" or "${PNG_FORMAT}", which every page has already`),
    value: v.object({ title: NameSchema, mimeType, extension: v.string() }),
  });

const PublishedIdSchema: Raw<string> = idOf("the typeId of a type, as types_list returns it");

const describedEntries = {
  typeId: IdSchema,
  title: NameSchema,
  description: DescriptionSchema,
  collections: mapOf({
    key: IdSchema,
    value: v.union([LiveSchema, DataSchema]),
  }),
  exports: exportsOf(NameSchema),
};

export const GuidesSchema: Raw<TypeGuides> = mapOf({ key: IdSchema, value: BodySchema });

export const TypeInfoRaw: Raw<TypeInfo> = v.object({ ...describedEntries, topics: v.array(IdSchema), version: CountSchema, updatedAt: TimestampSchema });

export const TypeInfoSchema: Schema<TypeInfo> = sealed(TypeInfoRaw);

export const TypeContentSchema: Raw<TypeContent> = v.object(htmlEntries);

export const TYPES_TOOL_PARAMS: { readonly [T in keyof TypesTools]: Raw<TypesTools[T]["params"]> } = {
  types_publish: v.object({
    ...describedEntries,
    exports: exportsOf(MimeTypeSchema),
    opId: OpIdSchema,
    baseVersion: told(CountSchema, "a whole number: 0 for a new type, or the version the type has"),
    guides: GuidesSchema,
    content: v.object(newHtmlEntries),
  }),
  types_get: v.object({ typeId: PublishedIdSchema, version: v.exactOptional(CountSchema) }),
  types_list: v.object(pagingEntries),
  types_guide: v.object({ typeId: PublishedIdSchema, topics: told(v.pipe(v.array(IdSchema), v.minLength(1)), "a list of at least one topic of the type, as types_list gives them") }),
};
