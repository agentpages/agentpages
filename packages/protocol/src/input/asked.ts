import { type Any, isArrayLike, isLiteral, isMapLike, isObjectLike, isPicklist, isRequired, isTold, isUnionLike, isVariantLike, type ObjectLike, type VariantLike } from "./shapes.js";
import { either } from "./words.js";

/** The values a field has to choose from, as JSON. */
export const choicesOf = (schema: Any): string[] => {
  if (isLiteral(schema)) return [JSON.stringify(schema.literal)];
  return isPicklist(schema) ? schema.options.map((option) => JSON.stringify(option)) : [];
};

/** The choices that tell an option of a variant from the others, as JSON. */
export const tagsOf = ({ key }: VariantLike, { entries }: ObjectLike): string[] => Object.entries(entries).flatMap(([name, schema]) => (name === key ? choicesOf(schema) : []));

const PLAIN: Record<string, string> = { string: '"…"', number: "0", boolean: "true" };

const objectSketch = ({ entries }: ObjectLike): string => {
  const fields = Object.entries(entries).filter(([, schema]) => isRequired(schema));
  return fields.length === 0 ? "{}" : `{ ${fields.map(([name, schema]) => `${JSON.stringify(name)}: ${sketch(schema)}`).join(", ")} }`;
};

/** The least that a value of a schema has, as JSON to fill in. */
function sketch(schema: Any): string {
  if (isObjectLike(schema)) return objectSketch(schema);
  if (isVariantLike(schema) || isUnionLike(schema)) return schema.options.slice(0, 1).map(objectSketch).join("");
  if (isArrayLike(schema)) return `[${sketch(schema.item)}]`;
  return choicesOf(schema)[0] ?? PLAIN[schema.type] ?? "{}";
}

/** The choices of a variant, and one of its options to fill in. There can be too many to show each. */
const variantSketch = (schema: VariantLike): string =>
  `an object whose ${schema.key} is ${either(schema.options.flatMap((option) => tagsOf(schema, option)))}, such as ${sketch(schema)}`;

const WORDS: Record<string, string> = { string: "text", boolean: "true or false" };

/** What a schema asks for, in words that follow "must be". */
export const asked = (schema: Any): string => {
  if (isTold(schema)) return schema.told.replace("{uuid}", () => crypto.randomUUID());
  if (isVariantLike(schema)) return variantSketch(schema);
  if (isUnionLike(schema)) return either(schema.options.map(objectSketch));
  if (isArrayLike(schema)) return `a list of ${asked(schema.item)}`;
  if (isMapLike(schema)) return `an object with ${asked(schema.map.value)} under each name`;
  if (isObjectLike(schema)) return objectSketch(schema);
  return either(choicesOf(schema)) || String(WORDS[schema.type]);
};

/** The names of the fields of an object. One that may be left out has a question mark. */
export const fieldsOf = ({ entries }: ObjectLike): string[] => Object.entries(entries).map(([name, schema]) => (isRequired(schema) ? name : `${name}?`));

