import type { JsonSchema } from "@agentpages/protocol";
import { LEVELS, LINK_PATTERN, LISTS, MAX_INDEX_LENGTH } from "../kinds.js";

type Fields = Record<string, JsonSchema>;

const object = (properties: Fields, required: string[]): JsonSchema => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});

const block = (kind: string, fields: Fields): JsonSchema => {
  const properties = { parent: { type: ["string", "null"] }, index: { type: "string", maxLength: MAX_INDEX_LENGTH }, kind: { const: kind }, ...fields };
  return object(properties, Object.keys(properties));
};

const YES: JsonSchema = { const: true };

const SPAN: JsonSchema = object(
  {
    text: { type: "string", minLength: 1 },
    bold: YES,
    italic: YES,
    code: YES,
    link: { type: "string", pattern: LINK_PATTERN.source },
  },
  ["text"],
);

const CONTENT: Fields = { content: { type: "array", items: { $ref: "#/$defs/span" } } };

/** The JSON Schema of the `data` of a block: one branch for each kind. */
export const BLOCK_SCHEMA: JsonSchema = {
  $defs: { span: SPAN },
  oneOf: [
    block("paragraph", CONTENT),
    block("quote", CONTENT),
    block("heading", { level: { enum: LEVELS }, ...CONTENT }),
    block("list-item", { list: { enum: LISTS }, ...CONTENT }),
    block("code", { text: { type: "string" } }),
    block("divider", {}),
  ],
};
