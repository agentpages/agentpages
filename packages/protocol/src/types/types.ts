import type { JsonObject } from "../common/types.js";
import type { McpUiCsp, McpUiPermissions } from "../pages/types.js";

/** A JSON Schema (2020-12). */
export type JsonSchema = JsonObject;

export interface TypeInfo {
  typeId: string;
  version: number;
  title: string;
  description: string;
  /** What `types_guide` teaches of it: the keys of `guides`, in order. */
  topics: string[];
  collections: Record<string, { schema: JsonSchema } | { live: string }>;
  exports: Record<string, { title: string; mimeType: string; extension: string }>;
  updatedAt: string;
}

/** What an agent must know to fill a page of a type: a text for each topic. */
export type TypeGuides = Record<string, string>;

export interface TypeContent {
  html: string;
  csp?: McpUiCsp;
  permissions?: McpUiPermissions;
}
