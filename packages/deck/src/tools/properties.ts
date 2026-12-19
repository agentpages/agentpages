import { refusedFor } from "./refused.js";

export type Properties = Record<string, unknown>;

const isProperties = (value: unknown): value is Properties => typeof value === "object" && value !== null && !Array.isArray(value);

/** What is there by name. Anything else is refused with what it takes. */
export const namedValues = (value: unknown, example: object): [string, unknown][] => {
  if (isProperties(value)) return Object.entries(value);
  throw refusedFor("attribute_value", `It is ${JSON.stringify(value)}, and takes values by their names, such as ${JSON.stringify(example)}.`);
};
