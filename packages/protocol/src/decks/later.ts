import type { Raw } from "../common/schemas.js";

/** A schema that also knows what only a later version takes: the names of fields or of choices, each with what to do until then. */
export const unlessLater = <T>(schema: Raw<T>, later: ReadonlyMap<string, string>): Raw<T> => {
  const dated = { ...schema, later };
  return dated;
};
