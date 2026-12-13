import type * as v from "valibot";
import type { JsonObject } from "../common/types.js";
import type { MapRules, Raw } from "../common/schemas.js";

export type Any = Raw<unknown>;

export type ObjectLike = Any & { readonly entries: Record<string, Any> };

export type VariantLike = Any & { readonly key: string; readonly options: readonly ObjectLike[] };

export const isObjectLike = (schema: Any): schema is ObjectLike => "entries" in schema;

export const isVariantLike = (schema: Any): schema is VariantLike => schema.type === "variant";

export const isUnionLike = (schema: Any): schema is Any & { options: readonly Any[] } => schema.type === "union";

export const isArrayLike = (schema: Any): schema is Any & { item: Any } => schema.type === "array";

export const isTupleLike = (schema: Any): schema is Any & { items: readonly Any[] } => "items" in schema;

export const isMapLike = (schema: Any): schema is Any & { map: MapRules<unknown> } => "map" in schema;

export const isPicklist = (schema: Any): schema is Any & { options: readonly unknown[] } => schema.type === "picklist";

export const isLiteral = (schema: Any): schema is Any & { literal: unknown } => schema.type === "literal";

export const isTold = (schema: Any): schema is Any & { told: string } => "told" in schema;

export const hasLater = (schema: Any): schema is Any & { later: ReadonlyMap<string, string> } => "later" in schema;

const isSchema = (part: v.GenericPipeItem): part is Any => part.kind === "schema";

const isPiped = (schema: Any): schema is Any & { pipe: readonly v.GenericPipeItem[] } => "pipe" in schema;

/** The schemas that a value has to fit one after the other. */
export const stepsOf = (schema: Any): readonly Any[] => (isPiped(schema) ? schema.pipe.filter(isSchema) : [schema]);

const isLazy = (schema: Any): schema is Any & { getter: () => Any } => schema.type === "lazy";

const isOptional = (schema: Any): schema is Any & { wrapped: Any } => schema.type === "exact_optional";

export const isRequired = (schema: Any): boolean => !isOptional(schema);

/** The schema of a field or an item, whether it may be left out or holds its own like. */
export const fieldOf = (schema: Any): Any => {
  if (isOptional(schema)) return fieldOf(schema.wrapped);
  return isLazy(schema) ? schema.getter() : schema;
};

export const isJsonObject = (input: unknown): input is JsonObject => typeof input === "object" && input !== null && !Array.isArray(input);
