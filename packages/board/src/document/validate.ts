import { type Schema, validate } from "@agentpages/protocol";
import { EditRefused, shown } from "@agentpages/things";

export const checked = <T>(schema: Schema<T>, input: unknown): T => {
  const result = validate(schema, input);
  if (result.ok) return result.value;
  const [{ path = [], message }] = result.issues;
  const value = path.reduce<unknown>((at, key) => typeof at === "object" && at !== null ? Reflect.get(at, key) : undefined, input);
  const error = new EditRefused("op_form", `${path.join(".")} received ${shown(value)}. ${message}.`);
  if (typeof path[1] === "number" && path[0] === "ops") error.refusal.opIndex = path[1];
  throw error;
};
