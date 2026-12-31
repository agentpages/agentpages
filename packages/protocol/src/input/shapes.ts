import type { JsonObject } from "../common/types.js";
import type { MapRules, Raw } from "../common/schemas.js";

export type Any = Raw<unknown>;

export type ObjectLike = Any & { readonly entries: Record<string, Any> };

export type VariantLike = Any & { readonly key: string; readonly options: readonly ObjectLike[] };

export const isObjectLike = (schema: Any): schema is ObjectLike => "entries" in schema;

export const isVariantLike = (schema: Any): schema is VariantLike => schema.type === "variant";

export const isUnionLike = (schema: Any): schema is Any & { options: readonly Any[] } => schema.type === "union";

export const isTupleLike = (schema: Any): schema is Any & { items: readonly Any[] } => schema.type === "tuple" || schema.type === "strict_tuple";

export const isArrayLike = (schema: Any): schema is Any & { item: Any } => schema.type === "array";

export const isMapLike = (schema: Any): schema is Any & { map: MapRules<unknown> } => "map" in schema;

export const isPicklist = (schema: Any): schema is Any & { options: readonly unknown[] } => schema.type === "picklist";

export const isLiteral = (schema: Any): schema is Any & { literal: unknown } => schema.type === "literal";

export const isTold = (schema: Any): schema is Any & { told: string } => "told" in schema;

const isOptional = (schema: Any): schema is Any & { wrapped: Any } => schema.type === "exact_optional";

export const isRequired = (schema: Any): boolean => !isOptional(schema);

/** The schema of a field, whether it may be left out or not. */
export const fieldOf = (schema: Any): Any => (isOptional(schema) ? schema.wrapped : schema);

/** A schema that knows the names of what only a later version takes, each with what to do until then. */
export const hasLater = (schema: Any): schema is Any & { later: ReadonlyMap<string, string> } => "later" in schema;

export const isJsonObject = (input: unknown): input is JsonObject => typeof input === "object" && input !== null && !Array.isArray(input);
