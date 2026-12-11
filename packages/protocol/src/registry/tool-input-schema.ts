import { toJsonSchema } from "@valibot/to-json-schema";
import type { JsonObject } from "../common/types.js";
import { DOC_DEFINITIONS } from "../documents/schemas.js";
import { TOOL_PARAMS } from "./tool-params.js";
import type { ToolName } from "./tools.js";

/** What JSON Schema says of the checks it cannot make itself: an object, or a text that holds base64. */
const STANDS_FOR: Record<string, JsonObject> = { raw_transform: { type: "object" }, raw_check: { type: "string", contentEncoding: "base64" } };

/** A JSON Schema of one object, as MCP asks of the `inputSchema` of a tool. */
export interface ToolInputSchema extends JsonObject {
  type: "object";
}

const isObject = (value: unknown): value is JsonObject => typeof value === "object" && value !== null && !Array.isArray(value);

/** A schema whose descriptions are each there once, the first time: an agent reads it from start to end. */
const saidOnce = (value: unknown, said: Set<unknown>): unknown => {
  if (Array.isArray(value)) return value.map((one: unknown) => saidOnce(one, said));
  return isObject(value) ? entriesOnce(value, said) : value;
};

const entriesOnce = (schema: JsonObject, said: Set<unknown>): JsonObject => {
  const entries = Object.entries(schema).flatMap(([key, value]): [string, unknown][] => {
    const isRepeat = key === "description" && said.has(value);
    if (key === "description") said.add(value);
    return isRepeat ? [] : [[key, saidOnce(value, said)]];
  });
  return Object.fromEntries(entries);
};

const REF = "#/$defs/";

/** The names of the definitions that a part of a schema refers to. */
const refsIn = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(refsIn);
  if (!isObject(value)) return [];
  const own = typeof value.$ref === "string" ? [value.$ref.slice(REF.length)] : [];
  return [...own, ...Object.values(value).flatMap(refsIn)];
};

/** A schema with only the definitions it uses. */
const withUsedDefinitions = ({ $defs, ...schema }: JsonObject): JsonObject => {
  const definitions = isObject($defs) ? $defs : {};
  const used = new Set(refsIn(schema));
  for (const name of used) for (const inner of refsIn(definitions[name])) used.add(inner);
  const kept = Object.entries(definitions).filter(([name]) => used.has(name));
  return kept.length === 0 ? schema : { ...schema, $defs: Object.fromEntries(kept) };
};

/**
 * The `inputSchema` of a tool, as JSON Schema 2020-12: one object, with no `allOf`. It accepts every valid input. JSON objects the protocol does
 * not interpret, and maps keyed by id, are plain objects in it, and a `blob` is a string that says it holds base64:
 * their content is checked by `TOOL_SCHEMAS` alone. Parts that documents' tools share are in `$defs`, and a description that says the same as an earlier one is left out.
 */
export const toolInputSchema = (tool: ToolName): ToolInputSchema => {
  const schema = toJsonSchema(TOOL_PARAMS[tool], {
    target: "draft-2020-12",
    errorMode: "ignore",
    definitions: DOC_DEFINITIONS,
    overrideAction: ({ valibotAction }) => STANDS_FOR[valibotAction.type],
  });
  return { ...entriesOnce(withUsedDefinitions({ ...schema }), new Set()), type: "object" };
};
