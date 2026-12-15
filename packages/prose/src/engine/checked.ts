import { type LiveVerdict, type Schema, validate } from "@agentpages/protocol";
import { malformed } from "./admit.js";

/** An input of a model, or why it is not one. */
export const checked = <T>(schema: Schema<T>, input: unknown): LiveVerdict<T> => {
  const result = validate(schema, input);
  if (result.ok) return result;
  const [{ message, path }] = result.issues;
  return malformed([[path].flat().join("."), message].filter(Boolean).join(": "));
};
