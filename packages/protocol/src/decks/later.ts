import * as v from "valibot";
import type { Raw } from "../common/schemas.js";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

interface Later {
  /** What there is. */
  expects: string;
  /** The names that a value goes by, of which one may be of a later version. */
  namesIn: (value: Record<string, unknown>) => unknown[];
  /** What to do until then, by the name. */
  instead: ReadonlyMap<string, string>;
}

const laterIn = (value: unknown, { namesIn, instead }: Later): string[] =>
  isRecord(value) ? namesIn(value).filter((name) => typeof name === "string").filter((name) => instead.has(name)) : [];

/** Refuses by name what is in a later version only, with what to do until then. */
export const unlessLater = <T>(schema: Raw<T>, later: Later): Raw<T> =>
  v.pipe(
    v.unknown(),
    v.check(
      (value) => laterIn(value, later).length === 0,
      ({ input }) => [later.expects, ...laterIn(input, later).map((name) => `"${name}" is not in this version: ${String(later.instead.get(name))}`)].join(". "),
    ),
    schema,
  );
