import { insteadOf, received } from "@agentpages/protocol";
import type { ErrorObject } from "ajv/dist/2020.js";

type Params = Record<string, unknown>;

/** What is wrong at one place of a value. */
export interface Finding {
  path: PropertyKey[];
  message: string;
}

const KINDS: Record<string, string> = { object: "an object", array: "a list", string: "text", number: "a number", integer: "a whole number", boolean: "true or false", null: "nothing (null)" };

const kindsOf = (type: unknown): string =>
  [type]
    .flat()
    .map((name) => KINDS[String(name)] ?? String(name))
    .join(" or ");

const jsonOf = (values: unknown): string => [values].flat().map((value) => JSON.stringify(value)).join(", ");

const BOUNDS: Record<string, string> = { ">=": "at least", "<=": "at most", ">": "more than", "<": "less than" };

const bound = ({ comparison, limit }: Params): string => `must be ${BOUNDS[String(comparison)]} ${String(limit)}`;

const propertiesOf = ({ parentSchema }: { parentSchema?: object }): string[] => {
  const { properties = {} }: { properties?: object } = { ...parentSchema };
  return Object.keys(properties);
};

/** What each keyword of JSON Schema asks for, in words. */
const ASKED: Record<string, (params: Params) => string> = {
  type: ({ type }) => `must be ${kindsOf(type)}`,
  enum: ({ allowedValues }) => `must be one of ${jsonOf(allowedValues)}`,
  const: ({ allowedValue }) => `must be ${JSON.stringify(allowedValue)}`,
  minLength: ({ limit }) => `must have at least ${String(limit)} characters`,
  maxLength: ({ limit }) => `must have at most ${String(limit)} characters`,
  minItems: ({ limit }) => `must have at least ${String(limit)} items`,
  maxItems: ({ limit }) => `must have at most ${String(limit)} items`,
  minProperties: ({ limit }) => `must have at least ${String(limit)} fields`,
  maxProperties: ({ limit }) => `must have at most ${String(limit)} fields`,
  minimum: bound,
  maximum: bound,
  exclusiveMinimum: bound,
  exclusiveMaximum: bound,
  multipleOf: ({ multipleOf }) => `must be a multiple of ${String(multipleOf)}`,
  pattern: ({ pattern }) => `must be text that fits the pattern ${String(pattern)}`,
  uniqueItems: ({ i, j }) => `must not have the same item twice, as at ${String(j)} and ${String(i)}`,
};

const MORE: Record<string, (error: ErrorObject) => Finding> = {
  required: ({ params }) => ({ path: [String(params.missingProperty)], message: "missing. The schema of the collection asks for it." }),
  additionalProperties: (error) => {
    const name = String(error.params.additionalProperty);
    return { path: [name], message: `there is no such field. ${insteadOf(name, propertiesOf(error))}` };
  },
};

const unescaped = (part: string): string | number => (/^\d+$/u.test(part) ? Number(part) : part.replaceAll("~1", "/").replaceAll("~0", "~"));

const pathOf = ({ instancePath }: ErrorObject): PropertyKey[] => instancePath.split("/").slice(1).map(unescaped);

const MOST_SHOWN = 300;

const otherwise = ({ keyword, schema }: ErrorObject): string => `does not fit what the schema of the collection says with ${keyword}: ${JSON.stringify(schema).slice(0, MOST_SHOWN)}`;

/** A finding of Ajv in plain words, at the place it is about. */
export const issueOf = (error: ErrorObject): Finding => {
  const at = pathOf(error);
  const more = MORE[error.keyword]?.(error);
  if (more !== undefined) return { path: [...at, ...more.path], message: more.message };
  const ask = ASKED[error.keyword]?.(error.params) ?? otherwise(error);
  return { path: at, message: `${ask}, not ${received(error.data)}.` };
};
