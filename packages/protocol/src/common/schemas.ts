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

/** The checks of this package whose message is what they expect. */
const SAID_IN_WORDS = new Set(["strict_object", "check"]);

export const expectationOf = (issue: v.BaseIssue<unknown>): string => (SAID_IN_WORDS.has(issue.type) ? issue.message : (issue.expected ?? issue.type));

const isJsonObject = (input: unknown): input is JsonObject =>
  typeof input === "object" && input !== null && !Array.isArray(input);

/** A schema that says in words what a value must be, for a refusal: they follow "must be". `{uuid}` in them is a fresh one. */
export const told = <T>(schema: Raw<T>, words: string): Raw<T> => {
  const worded = { ...schema, told: words };
  return worded;
};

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

export const JsonObjectSchema: Raw<JsonObject> = told(jsonObject(NOT_AN_ARRAY), NOT_AN_ARRAY);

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
export const mapOf = <T>({ key, value }: MapRules<T>): Raw<Record<string, T>> => {
  const schema = v.pipe(
    JsonObjectSchema,
    v.rawTransform<JsonObject, Record<string, T>>(({ dataset, addIssue, NEVER }) => {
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
  const mapped = { ...schema, map: { key, value } };
  return mapped;
};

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

export const IdSchema: Raw<string> = told(v.pipe(v.string(), v.regex(ID_PATTERN)), "1 to 128 letters, digits, _ or -");

export const UuidSchema: Raw<string> = v.pipe(v.string(), v.regex(UUID_PATTERN));

export const TimestampSchema: Raw<string> = v.pipe(
  v.string(),
  v.regex(TIMESTAMP_PATTERN),
  v.rawCheck(({ dataset, addIssue }) => {
    if (dataset.typed && !isRealDay(dataset.value)) addIssue({ expected: "a day that exists" });
  }),
);

export const Base64Schema: Raw<string> = told(
  v.pipe(
    v.string(),
    v.rawCheck(({ dataset, addIssue }) => {
      if (dataset.typed && !isBase64(dataset.value)) addIssue({ expected: "canonical base64" });
    }),
  ),
  "base64 in the standard alphabet, with padding",
);

export const NameSchema: Raw<string> = told(v.pipe(v.string(), v.regex(NAME_PATTERN)), "text of 1 to 255 characters");

export const DescriptionSchema: Raw<string> = told(v.pipe(v.string(), v.regex(DESCRIPTION_PATTERN)), "text of at most 1024 characters");

export const BodySchema: Raw<string> = told(v.pipe(v.string(), v.regex(BODY_PATTERN)), "text of at most 65536 characters");

export const CountSchema: Raw<number> = told(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(MAX_COUNT)), "a whole number from 0");

export const LimitSchema: Raw<number> = told(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(MAX_LIMIT)), `a whole number from 1 to ${MAX_LIMIT}`);

export const EmptySchema: Raw<Empty> = v.pipe(JsonObjectSchema, v.object({}));

export const pagingEntries: { cursor: Optional<string>; limit: Optional<number> } = {
  cursor: v.exactOptional(told(v.pipe(v.string(), v.regex(CURSOR_PATTERN)), "the nextCursor of the last result of this tool, as it was")),
  limit: v.exactOptional(LimitSchema),
};

export const PagingSchema: Raw<Paging> = v.pipe(JsonObjectSchema, v.object(pagingEntries));

const isOn: Optional<boolean> = v.exactOptional(v.boolean());

/** The styles of words that are on or off, but for the first, with which a tool says what `false` does. */
export const MARK_FIELDS: Record<"italic" | "underline" | "strike" | "code", Optional<boolean>> = { italic: isOn, underline: isOn, strike: isOn, code: isOn };
