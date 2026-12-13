import * as v from "valibot";
import type { MapRules } from "../common/schemas.js";
import type { JsonObject } from "../common/types.js";
import type { Issue } from "../common/validate.js";
import { asked, choicesOf, fieldsOf } from "./asked.js";
import {
  type Any,
  fieldOf,
  hasLater,
  isArrayLike,
  isJsonObject,
  isMapLike,
  isObjectLike,
  isRequired,
  isTupleLike,
  isUnionLike,
  isVariantLike,
  type ObjectLike,
  stepsOf,
  type VariantLike,
} from "./shapes.js";
import { alike, either, received } from "./words.js";

/** A value, the schema it is for and where it is. */
interface Given {
  schema: Any;
  input: unknown;
  path: readonly PropertyKey[];
  /** Which of several objects it is, for a field that this one does not have. */
  among?: string;
}

type GivenObject = Given & { schema: ObjectLike; input: JsonObject };

const under = ({ path }: Given, key: PropertyKey): PropertyKey[] => [...path, key];

const didYouMean = (names: readonly string[], wanted: unknown): string =>
  alike(names, typeof wanted === "string" ? wanted : "")
    .slice(0, 1)
    .map((name) => ` Did you mean ${name}?`)
    .join("");

const isJsonText = (input: unknown): boolean => typeof input === "string" && /^\s*[[{]/u.test(input);

const wrongKind = ({ schema, input, path }: Given): Issue => {
  const isUnread = schema.type !== "string" && isJsonText(input);
  const came = isUnread ? "a text that holds JSON. Send the JSON itself" : received(input);
  return { path, message: `must be ${asked(schema)}, not ${came}.${didYouMean(choicesOf(schema), input)}` };
};

/** A schema of an object whose fields may all be left out takes a list too. */
const isListForObject = ({ schema, input }: Given): boolean => Array.isArray(input) && (isObjectLike(schema) || isMapLike(schema));

const unfit = (given: Given): Issue[] => (v.is(given.schema, given.input) && !isListForObject(given) ? [] : [wrongKind(given)]);

const without = (names: readonly string[], others: readonly string[]): string[] => names.filter((name) => !others.includes(name));

/** The fields an object has and should not, each with the one it stands for, if it is like one that is not there. */
const strays = ({ schema, input }: GivenObject): { name: string; meant: string | undefined }[] => {
  const names = Object.keys(schema.entries);
  const free = without(names, Object.keys(input));
  return without(Object.keys(input), names).map((name) => ({ name, meant: alike(free, name)[0] }));
};

const fieldsText = (fields: readonly string[]): string => (fields.length === 0 ? "Send an empty object, {}." : `The fields are ${fields.join(", ")}.`);

const strayText = ({ schema, among = "" }: GivenObject, meant: string | undefined): string =>
  `there is no such field${among}. ${meant === undefined ? fieldsText(fieldsOf(schema)) : `Did you mean ${meant}?`}`;

/** A client that fills in every field sends null for one that is not there. */
const inField = (field: Any, given: Given): Issue[] =>
  given.input === null && !isRequired(field) ? [{ path: given.path, message: `must not be null. Leave it out, or send ${asked(given.schema)}.` }] : mistakesIn(given);

const inObject = (given: GivenObject): Issue[] => {
  const { schema, input } = given;
  const stray = strays(given);
  const meant = new Set(stray.map((one) => one.meant));
  const fields = Object.entries(schema.entries);
  return [
    ...stray.map((one): Issue => ({ path: under(given, one.name), message: strayText(given, one.meant) })),
    ...fields
      .filter(([name, field]) => isRequired(field) && !Object.hasOwn(input, name) && !meant.has(name))
      .map(([name, field]): Issue => ({ path: under(given, name), message: `missing. It must be ${asked(field)}.` })),
    ...fields.filter(([name]) => Object.hasOwn(input, name)).flatMap(([name, field]) => inField(field, { schema: fieldOf(field), input: input[name], path: under(given, name) })),
  ];
};

/** What is wrong with a field whose value is not one of some choices, or that is not there. */
const unchosen = ({ input, path }: Given, { key, choices }: { key: string; choices: string[] }): Issue => {
  const isThere = isJsonObject(input) && Object.hasOwn(input, key);
  const wrong = isThere ? `must be ${either(choices)}, not ${received(input[key])}.${didYouMean(choices, input[key])}` : `missing. It must be ${either(choices)}.`;
  return { path: [...path, key], message: wrong };
};

/** The choices that tell an option of a variant from the others, as JSON. */
const tagsOf = ({ key }: VariantLike, { entries }: ObjectLike): string[] => Object.entries(entries).flatMap(([name, schema]) => (name === key ? choicesOf(schema) : []));

const inVariant = (given: Given & { schema: VariantLike; input: JsonObject }): Issue[] => {
  const { key, options } = given.schema;
  const tag = JSON.stringify(given.input[key]);
  const chosen = options.find((option) => tagsOf(given.schema, option).includes(tag));
  if (chosen === undefined) return [unchosen(given, { key, choices: options.flatMap((option) => tagsOf(given.schema, option)) })];
  return inObject({ ...given, schema: chosen, among: ` in ${key} ${tag}` });
};

/** How many fields of an object are, or are like, those of a schema. */
const likeness = ({ entries }: ObjectLike, input: JsonObject): number =>
  Object.keys(input).filter((name) => Object.hasOwn(entries, name)).length + Object.keys(input).filter((name) => alike(Object.keys(entries), name).length > 0).length;

const inUnion = (given: Given & { input: JsonObject }, options: readonly ObjectLike[]): Issue[] => {
  const shared = options.map((schema) => likeness(schema, given.input));
  const most = Math.max(1, ...shared);
  return options
    .filter((_, at) => shared[at] === most)
    .slice(0, 1)
    .flatMap((schema) => inObject({ ...given, schema }));
};

const inMap = (given: Given & { input: JsonObject }, { key, value }: MapRules<unknown>): Issue[] => {
  const names = Object.keys(given.input);
  const wrong = names.filter((name) => !v.is(key, name)).map((name): Issue => ({ path: under(given, name), message: `this name must be ${asked(key)}.` }));
  return [...wrong, ...names.flatMap((name) => mistakesIn({ schema: value, input: given.input[name], path: under(given, name) }))];
};

const inPlaces = (given: Given, [schemas, items]: [readonly Any[], readonly unknown[]]): Issue[] =>
  schemas.length === items.length ? schemas.flatMap((schema, at) => mistakesIn({ schema, input: items[at], path: under(given, at) })) : [];

const inList = (given: Given, items: readonly unknown[]): Issue[] => {
  if (isTupleLike(given.schema)) return inPlaces(given, [given.schema.items, items]);
  const lists = [given.schema, ...(isUnionLike(given.schema) ? given.schema.options : [])].filter(isArrayLike);
  return lists.flatMap(({ item }) => items.flatMap((input, at) => mistakesIn({ schema: fieldOf(item), input, path: under(given, at) })));
};

const inParts = (given: Given): Issue[] => {
  const { schema, input } = given;
  if (Array.isArray(input)) return inList(given, input);
  if (!isJsonObject(input)) return [];
  if (isMapLike(schema)) return inMap({ ...given, input }, schema.map);
  if (isVariantLike(schema)) return inVariant({ ...given, schema, input });
  if (isUnionLike(schema)) return inUnion({ ...given, input }, schema.options.filter(isObjectLike));
  return isObjectLike(schema) ? inObject({ ...given, schema, input }) : [];
};

/** What an input asks for that only a later version has. */
const notYet = ({ schema, input, path }: Given): Issue[] => {
  if (!hasLater(schema) || !isJsonObject(input)) return [];
  const names = isVariantLike(schema) ? [input[schema.key]] : Object.keys(input);
  return names
    .map(String)
    .filter((name) => schema.later.has(name))
    .map((name) => ({ path, message: `${JSON.stringify(name)} is not in this version: ${String(schema.later.get(name))}.` }));
};

const inOneStep = (given: Given): Issue[] => {
  const later = notYet(given);
  const inside = later.length > 0 ? later : inParts(given);
  return inside.length > 0 ? inside : unfit(given);
};

function mistakesIn(given: Given): Issue[] {
  const steps = stepsOf(given.schema);
  if (steps.length < 2) return inOneStep(given);
  for (const schema of steps) {
    const mistakes = mistakesIn({ ...given, schema });
    if (mistakes.length > 0) return mistakes;
  }
  return [];
}

const WRAPPERS = ["params", "arguments", "args", "input"];

/** The name under which a whole input was put, in place of being the input. */
const wrapperIn = (schema: Any, input: unknown): string | undefined =>
  isJsonObject(input) && isObjectLike(schema) ? WRAPPERS.find((name) => isJsonObject(input[name]) && !Object.keys(input).some((key) => Object.hasOwn(schema.entries, key))) : undefined;

/** Everything that is wrong with an input: unlike a schema by itself, this also refuses a field that no schema has. */
export const mistakesOf = (schema: Any, input: unknown): Issue[] => {
  const wrapper = wrapperIn(schema, input);
  return wrapper === undefined ? mistakesIn({ schema, input, path: [] }) : [{ path: [wrapper], message: "there is no such field. Send the fields that are in it by themselves." }];
};
