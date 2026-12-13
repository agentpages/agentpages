import { problemOf, type Schema, validate } from "@agentpages/protocol";
import { EditRefused } from "@agentpages/things";

export const checked = <T>(schema: Schema<T>, input: unknown): T => {
  const result = validate(schema, input);
  if (result.ok) return result.value;
  const { message, opIndex } = problemOf(result.issues);
  const error = new EditRefused("op_form", message);
  if (opIndex !== undefined) error.refusal.opIndex = opIndex;
  throw error;
};
