import * as v from "valibot";
import type { Raw } from "../common/schemas.js";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

interface Later {
  /** What there is. */
  expects: string;
  /** The names that a value goes by, of which one may be of a later version. */
  namesIn: (value: Record<string, unknown>) => unknown[];
  /** What to do until then, by the name. */
  instead: ReadonlyMap<unknown, string>;
}

/** Refuses by name what is in a later version only, with what to do until then. */
export const unlessLater = <T>(schema: Raw<T>, { expects, namesIn, instead }: Later): Raw<T> =>
  v.pipe(
    v.unknown(),
    v.rawCheck(({ dataset, addIssue }) => {
      const name = dataset.typed && isRecord(dataset.value) ? namesIn(dataset.value).find((one) => instead.has(one)) : undefined;
      if (name !== undefined) addIssue({ expected: `${expects}. "${String(name)}" is not in this version: ${String(instead.get(name))}` });
    }),
    schema,
  );
