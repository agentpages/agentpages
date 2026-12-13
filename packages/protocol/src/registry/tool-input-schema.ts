import { toJsonSchema } from "@valibot/to-json-schema";
import type { Raw } from "../common/schemas.js";
import type { JsonObject } from "../common/types.js";
import { DOC_EDIT_PARTS } from "../documents/schemas.js";
import { TOOL_PARAMS } from "./tool-params.js";
import type { ToolName } from "./tools.js";

/** What JSON Schema says of the checks it cannot make itself: an object, or a text that holds base64. */
const STANDS_FOR: Record<string, JsonObject> = { raw_transform: { type: "object" }, raw_check: { type: "string", contentEncoding: "base64" } };

/** The parts that a tool's schema has more than once, by the name under which `$defs` has them once. */
const PARTS: { readonly [T in ToolName]?: Record<string, Raw<unknown>> } = { doc_edit: DOC_EDIT_PARTS };

/** A JSON Schema of one object, as MCP asks of the `inputSchema` of a tool. */
export interface ToolInputSchema extends JsonObject {
  type: "object";
}

/**
 * The `inputSchema` of a tool, as JSON Schema 2020-12: one object, with no `allOf`, and no field but those it names. It accepts every valid input. JSON objects the protocol does
 * not interpret, and maps keyed by id, are plain objects in it, and a `blob` is a string that says it holds base64:
 * their content is checked by `TOOL_SCHEMAS` alone. It names no dialect: 2020-12 is the one that
 * [MCP](https://modelcontextprotocol.io/specification/2025-11-25/basic#json-schema-usage) takes it for then.
 */
export const toolInputSchema = (tool: ToolName): ToolInputSchema => {
  const { $schema: _dialect, ...schema } = toJsonSchema(TOOL_PARAMS[tool], {
    errorMode: "ignore",
    definitions: PARTS[tool] ?? {},
    overrideSchema: ({ valibotSchema, jsonSchema }) =>
      valibotSchema.type === "object"
        ? { ...jsonSchema, additionalProperties: false }
        : valibotSchema.type === "strict_tuple" && Array.isArray(jsonSchema.items)
          ? { type: "array", prefixItems: jsonSchema.items, minItems: jsonSchema.items.length, maxItems: jsonSchema.items.length, items: false }
          : undefined,
    overrideAction: ({ valibotAction }) => STANDS_FOR[valibotAction.type],
  });
  return { ...schema, type: "object" };
};
