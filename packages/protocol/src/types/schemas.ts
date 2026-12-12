import * as v from "valibot";
import { ID_PATTERN } from "../common/patterns.js";
import {
  BodySchema,
  CountSchema,
  DescriptionSchema,
  IdSchema,
  JsonObjectSchema,
  mapOf,
  NameSchema,
  PagingSchema,
  type Raw,
  TimestampSchema,
  UuidSchema,
} from "../common/schemas.js";
import { exchange, sealed } from "../common/seal.js";
import type { ExchangeSchemas, Schema } from "../common/validate.js";
import { htmlEntries } from "../pages/schemas.js";
import { PDF_FORMAT } from "./constants.js";
import type { TypesTools } from "./tools.js";
import type { TypeContent, TypeGuides, TypeInfo } from "./types.js";

type Collection = TypeInfo["collections"][string];

const LiveSchema: Raw<Collection> = v.object({ live: v.string() });

const DataSchema: Raw<Collection> = v.object({ schema: JsonObjectSchema });

const isLive = (input: unknown): boolean => typeof input === "object" && input !== null && "live" in input;

const describedEntries = {
  typeId: IdSchema,
  title: NameSchema,
  description: DescriptionSchema,
  collections: mapOf({
    key: IdSchema,
    value: v.lazy((input) => (isLive(input) ? LiveSchema : DataSchema)),
  }),
  exports: mapOf({
    key: v.pipe(v.string(), v.regex(ID_PATTERN), v.notValue(PDF_FORMAT)),
    value: v.object({ title: NameSchema, mimeType: NameSchema, extension: v.string() }),
  }),
};

const GuidesSchema: Raw<TypeGuides> = mapOf({ key: IdSchema, value: BodySchema });

export const TypeInfoRaw: Raw<TypeInfo> = v.object({ ...describedEntries, topics: v.array(IdSchema), version: CountSchema, updatedAt: TimestampSchema });

export const TypeInfoSchema: Schema<TypeInfo> = sealed(TypeInfoRaw);

export const TypeContentSchema: Raw<TypeContent> = v.object(htmlEntries);

export const TYPES_TOOL_PARAMS: { readonly [T in keyof TypesTools]: Raw<TypesTools[T]["params"]> } = {
  types_publish: v.object({
    ...describedEntries,
    opId: UuidSchema,
    baseVersion: CountSchema,
    guides: GuidesSchema,
    content: TypeContentSchema,
  }),
  types_get: v.object({ typeId: IdSchema, version: v.exactOptional(CountSchema) }),
  types_list: PagingSchema,
  types_guide: v.object({ typeId: IdSchema, topics: v.array(IdSchema) }),
};

export const TYPES_TOOL_SCHEMAS: ExchangeSchemas<TypesTools> = {
  types_publish: exchange(TYPES_TOOL_PARAMS.types_publish, TypeInfoRaw),
  types_get: exchange(
    TYPES_TOOL_PARAMS.types_get,
    v.intersect([TypeInfoRaw, v.object({ guides: GuidesSchema, content: TypeContentSchema })]),
  ),
  types_list: exchange(
    TYPES_TOOL_PARAMS.types_list,
    v.object({ types: v.array(TypeInfoRaw), nextCursor: v.exactOptional(v.string()) }),
  ),
  types_guide: exchange(TYPES_TOOL_PARAMS.types_guide, v.object({ guides: GuidesSchema })),
};
