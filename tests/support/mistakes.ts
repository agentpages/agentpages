import { type Answer, pathText, toolInputSchema, type ToolName } from "@agentpages/protocol";
import * as fc from "fast-check";
import { isObject, type JsonObject } from "./json.ts";
import { subject } from "./subjects.ts";
import { type Path, withChange } from "./values.ts";

/** An input that a tool must refuse, and what its refusal must say. */
export interface Mistake {
  what: string;
  input: unknown;
  /** Where it is, as the refusal names it. */
  at: string;
  says: string[];
}

/** A place of a valid input, and what the listing of the tool says of it. */
interface Place {
  whole: unknown;
  definitions: JsonObject;
  path: Path;
  node: JsonObject;
}

interface Wrong {
  what: string;
  value: unknown;
  says?: string[];
}

const objectIn = (value: unknown): JsonObject => (isObject(value) ? value : {});

const listIn = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const valueAt = (whole: unknown, path: Path): unknown => path.reduce<unknown>((value, key) => (Array.isArray(value) ? listIn(value)[Number(key)] : objectIn(value)[key]), whole);

const isOfOption = (option: JsonObject, value: JsonObject): boolean => {
  const fields = objectIn(option.properties);
  return Object.entries(value).every(([name, part]) => Object.hasOwn(fields, name) && (objectIn(fields[name]).const ?? part) === part);
};

/** The schema of a place without references, and the one of several objects that the value there is. */
const plain = ({ node, definitions, whole, path }: Place): JsonObject => {
  const named = typeof node.$ref === "string" ? objectIn(definitions[node.$ref.replace("#/$defs/", "")]) : node;
  const options = listIn(named.oneOf ?? named.anyOf).map(objectIn);
  const value = valueAt(whole, path);
  return options.find((option) => isObject(value) && isOfOption(option, value)) ?? named;
};

/** Whether a text may be empty. */
const takesNothing = (node: JsonObject): boolean => node.minLength === undefined && (typeof node.pattern !== "string" || new RegExp(node.pattern, "u").test(""));

const tooLow = (node: JsonObject): number => (typeof node.minimum === "number" ? node.minimum - 1 : -1);

const ofType = (node: JsonObject): Wrong[] => {
  if (node.type === "integer") {
    const low = tooLow(node);
    return [{ what: "a number in quotes", value: "1", says: ['not the text "1"'] }, { what: "half a number", value: 1.5, says: ["not 1.5"] }, { what: "a number too low", value: low, says: [`not ${String(low)}`] }];
  }
  if (node.type === "array") return [{ what: "no list", value: {}, says: ["not an empty object"] }, ...(node.minItems === 1 ? [{ what: "an empty list", value: [], says: ["not an empty list"] }] : [])];
  if (node.type === "object") return [{ what: "a list for an object", value: [], says: ["not an empty list"] }, { what: "an object as text", value: "{}", says: ["Send the JSON itself"] }];
  return node.type === "string" && !takesNothing(node) ? [{ what: "an empty text", value: "", says: ['not the text ""'] }] : [];
};

const choicesIn = (node: JsonObject): string[] => [...listIn(node.enum), ...(Object.hasOwn(node, "const") ? [node.const] : [])].map((choice) => JSON.stringify(choice));

/** Values that a place must not have. `null` is never one: a field is left out instead. */
const wrongValues = (node: JsonObject): Wrong[] => {
  const choices = choicesIn(node);
  const always: Wrong[] = [
    { what: "null", value: null, says: ["null"] },
    { what: "a wrong type", value: node.type === "boolean" ? "true" : true, says: ["not "] },
    ...(choices.length === 0 ? [] : [{ what: "none of the choices", value: "zzyzx", says: choices }]),
  ];
  return [...always.filter(({ value }) => value !== node.const), ...ofType(node)];
};

const valueMistakes = ({ whole, path, node: raw }: Place, node: JsonObject): Mistake[] => {
  const allowsText = listIn(raw.anyOf).some((option) => objectIn(option).type === "string");
  return wrongValues(node)
    .filter(({ value }) => !(allowsText && typeof value === "string"))
    .map(({ what, value, says = [] }) => ({ what, input: withChange(whole, { path, replacement: value, remove: false }), at: pathText(path), says }));
};

const fieldMistakes = ({ whole, path }: Place, node: JsonObject): Mistake[] => {
  const value = objectIn(valueAt(whole, path));
  const changed = (part: JsonObject): unknown => withChange(whole, { path, replacement: part, remove: false });
  const without = (name: string): JsonObject => Object.fromEntries(Object.entries(value).filter(([field]) => field !== name));
  const spelled = Object.keys(value).map((name): Mistake => ({ what: "a misspelled field", input: changed({ ...without(name), [`${name}s`]: value[name] }), at: pathText(path), says: [name] }));
  const missing = listIn(node.required).map(String).map((name): Mistake => ({ what: "a missing field", input: changed(without(name)), at: pathText(path), says: [name] }));
  return [{ what: "an unknown field", input: changed({ ...value, zzyzx: 1 }), at: pathText([...path, "zzyzx"]), says: ["there is no such field"] }, ...spelled, ...missing];
};

const partsOf = (place: Place, node: JsonObject): Place[] => {
  const value = valueAt(place.whole, place.path);
  const under = (key: string | number, part: unknown): Place => ({ ...place, path: [...place.path, key], node: objectIn(part) });
  if (Array.isArray(value)) return value.map((_, at) => under(at, Array.isArray(node.prefixItems) ? node.prefixItems[at] : node.items));
  return Object.entries(objectIn(node.properties)).flatMap(([name, part]) => (Object.hasOwn(objectIn(value), name) ? [under(name, part)] : []));
};

const mistakesAt = (place: Place): Mistake[] => {
  const node = plain(place);
  const isClosed = node.additionalProperties === false;
  return [...(place.path.length === 0 ? [] : valueMistakes(place, node)), ...(isClosed ? fieldMistakes(place, node) : []), ...partsOf(place, node).flatMap(mistakesAt)];
};

/** Every mistake that the listing of a tool tells one could make, in some valid inputs of it. */
export const mistakesOfTool = (tool: ToolName): Mistake[] => {
  const node = objectIn(toolInputSchema(tool));
  const samples = fc.sample(subject(`${tool} params`).shape.valid, { numRuns: 12, seed: 7 });
  return samples.flatMap((whole) => mistakesAt({ whole, definitions: objectIn(node.$defs), path: [], node }));
};

/** What validators and thrown errors say, which no agent may read. */
const RAW = /\bexpected\b|\binvalid\b|\[object|undefined|\bNaN\b|data\/|\(\?|\^\[|\$\/|is not a function|cannot read/iu;

/** What tells how to go on: what is allowed, which field was meant or which there are. */
const REMEDY = /must be|must not be null\. Leave it out|Did you mean|The fields are|Send /u;

/** What is wrong with the answer to a mistake. Nothing when it is a refusal from which alone an agent can put its call right. */
export const faultsIn = (answer: Answer, { at, says }: Mistake): string[] => {
  if (answer.kind !== "failure" || answer.failure.error !== "InvalidParams") return ["it is not refused"];
  const { message } = answer.failure;
  const unsaid = [at, ...says].filter((words) => !message.includes(words)).map((words) => `it does not say ${words}`);
  return [...unsaid, ...(RAW.test(message) ? ["it has the words of a validator"] : []), ...(REMEDY.test(message) ? [] : ["it does not say what to do"])];
};

/** The fields that a tool cannot do without. */
export const requiredOf = (tool: ToolName): string[] => listIn(toolInputSchema(tool).required).map(String);
