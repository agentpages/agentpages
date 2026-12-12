import * as v from "valibot";
import { isBase64 } from "./bytes.js";
import { MAX_COUNT, MAX_LIMIT } from "./constants.js";
import {
  BODY_PATTERN,
  CURSOR_PATTERN,
  DESCRIPTION_PATTERN,
  ID_PATTERN,
  NAME_PATTERN,
  TIMESTAMP_PATTERN,
  UUID_PATTERN,
} from "./patterns.js";
import type { Empty, JsonObject, Paging } from "./types.js";

/** A schema before it is sealed for export. */
export type Raw<T> = v.GenericSchema<unknown, T>;

export type Optional<T> = v.ExactOptionalSchema<Raw<T>, undefined>;

type Finding = NonNullable<Parameters<v.RawTransformContext<unknown>["addIssue"]>[0]>;

interface Entry {
  name: string;
  item: unknown;
}

export interface MapRules<T> {
  key: Raw<string>;
  value: Raw<T>;
}

export const expectationOf = (issue: v.BaseIssue<unknown>): string => (issue.type === "strict_object" ? issue.message : (issue.expected ?? issue.type));

const isJsonObject = (input: unknown): input is JsonObject =>
  typeof input === "object" && input !== null && !Array.isArray(input);

const NOT_AN_ARRAY = "a JSON object";

/** A JSON object, passed on exactly as it came. What is neither an object nor an array is told to be `expected`. */
const jsonObject = (expected: string): Raw<JsonObject> =>
  v.pipe(
    v.unknown(),
    v.rawTransform<unknown, JsonObject>(({ dataset, addIssue, NEVER }) => {
      if (isJsonObject(dataset.value)) return dataset.value;
      addIssue({ expected: Array.isArray(dataset.value) ? NOT_AN_ARRAY : expected });
      return NEVER;
    }),
  );

export const JsonObjectSchema: Raw<JsonObject> = jsonObject(NOT_AN_ARRAY);

/**
 * A JSON object that refuses what is no object in the words of `v.object`. It is the first check of params that
 * start with a field which is not required.
 */
export const NoArraySchema: Raw<JsonObject> = jsonObject("Object");

/** The issues of one entry of an object, each placed under the entry's key. */
const underKey = ({ name, item }: Entry, schema: Raw<unknown>): v.BaseIssue<unknown>[] =>
  v.safeParse(v.object({ [name]: schema }), { [name]: item }).issues ?? [];

const keyProblems = (entry: Entry, key: Raw<string>): Finding[] =>
  underKey(entry, v.pipe(v.unknown(), v.transform(() => entry.name), key)).map((issue) => ({
    expected: `key ${expectationOf(issue)}`,
    path: issue.path,
  }));

/** What is wrong with one value of an object. */
const valueProblems = (entry: Entry, value: Raw<unknown>): Finding[] =>
  underKey(entry, value).map((issue) => ({ expected: expectationOf(issue), path: issue.path }));

/**
 * An object used as a map. Unlike `v.record`, it checks and keeps every key, `constructor` and `__proto__` included.
 */
export const mapOf = <T>({ key, value }: MapRules<T>): Raw<Record<string, T>> =>
  v.pipe(
    JsonObjectSchema,
    v.rawTransform(({ dataset, addIssue, NEVER }) => {
      const entries = Object.entries(dataset.value).map(([name, item]) => ({ name, item }));
      const problems = entries.flatMap((entry) => [...keyProblems(entry, key), ...valueProblems(entry, value)]);
      problems.forEach((problem) => {
        addIssue(problem);
      });
      return problems.length > 0
        ? NEVER
        : Object.fromEntries(entries.map((entry) => [entry.name, v.parse(value, entry.item)]));
    }),
  );

type Told = (issue: v.StrictObjectIssue) => string;

/**
 * An object with no field but these. A field it does not have is refused with the names of those it has, and one it
 * lacks with its own. `place` follows the names, and says which object it is.
 */
export const closed = <Entries extends v.ObjectEntries>(entries: Entries, place = ""): v.StrictObjectSchema<Entries, Told> =>
  v.strictObject(entries, ({ expected }) => `${expected === "never" ? `one of ${Object.keys(entries).join(", ")}` : expected}${place}`);

/** One of several objects. `expects` names them all, for a value that is none of them. */
export const oneOf = <Options extends v.UnionOptions>(expects: string, options: Options): v.UnionSchema<Options, undefined> => ({
  ...v.union(options),
  expects,
});

/** A schema that says in its JSON Schema what a value is for. */
export const described = <T>(schema: Raw<T>, description: string): Raw<T> => v.pipe(schema, v.description(description));

const isRealDay = (timestamp: string): boolean =>
  new Date(timestamp).getUTCDate() === Number(timestamp.slice(8, 10));

export const IdSchema: Raw<string> = v.pipe(v.string(), v.regex(ID_PATTERN));

export const UuidSchema: Raw<string> = v.pipe(v.string(), v.regex(UUID_PATTERN));

export const TimestampSchema: Raw<string> = v.pipe(
  v.string(),
  v.regex(TIMESTAMP_PATTERN),
  v.rawCheck(({ dataset, addIssue }) => {
    if (dataset.typed && !isRealDay(dataset.value)) addIssue({ expected: "a day that exists" });
  }),
);

export const Base64Schema: Raw<string> = v.pipe(
  v.string(),
  v.rawCheck(({ dataset, addIssue }) => {
    if (dataset.typed && !isBase64(dataset.value)) addIssue({ expected: "canonical base64" });
  }),
);

export const NameSchema: Raw<string> = v.pipe(v.string(), v.regex(NAME_PATTERN));

export const DescriptionSchema: Raw<string> = v.pipe(v.string(), v.regex(DESCRIPTION_PATTERN));

export const BodySchema: Raw<string> = v.pipe(v.string(), v.regex(BODY_PATTERN));

export const CountSchema: Raw<number> = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(MAX_COUNT));

export const LimitSchema: Raw<number> = v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(MAX_LIMIT));

export const EmptySchema: Raw<Empty> = v.pipe(JsonObjectSchema, v.object({}));

export const pagingEntries: { cursor: Optional<string>; limit: Optional<number> } = {
  cursor: v.exactOptional(v.pipe(v.string(), v.regex(CURSOR_PATTERN))),
  limit: v.exactOptional(LimitSchema),
};

export const PagingSchema: Raw<Paging> = v.pipe(JsonObjectSchema, v.object(pagingEntries));

/**
 * The params of a view method as a Store tool takes them: one object of the method's entries and `pageId`, so that
 * its JSON Schema is a single object, as an MCP `inputSchema` must be.
 */
export const ofPage = <Entries extends v.ObjectEntries>(
  entries: Entries,
): v.ObjectSchema<Entries & { pageId: Raw<string> }, undefined> => v.object({ ...entries, pageId: UuidSchema });
