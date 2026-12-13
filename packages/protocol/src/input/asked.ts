import { type Any, fieldOf, isArrayLike, isLiteral, isMapLike, isObjectLike, isPicklist, isRequired, isTold, isUnionLike, isVariantLike, type ObjectLike } from "./shapes.js";
import { either } from "./words.js";

/** The values a field has to choose from, as JSON. */
export const choicesOf = (schema: Any): string[] => {
  if (isLiteral(schema)) return [JSON.stringify(schema.literal)];
  return isPicklist(schema) ? schema.options.map((option) => JSON.stringify(option)) : [];
};

const PLAIN: Record<string, string> = { string: '"…"', number: "0", boolean: "true" };

const objectSketch = ({ entries }: ObjectLike): string => {
  const fields = Object.entries(entries).filter(([, schema]) => isRequired(schema));
  return fields.length === 0 ? "{}" : `{ ${fields.map(([name, schema]) => `${JSON.stringify(name)}: ${sketch(schema)}`).join(", ")} }`;
};

/** The least that a value of a schema has, as JSON to fill in. */
function sketch(schema: Any): string {
  if (isObjectLike(schema)) return objectSketch(schema);
  if (isVariantLike(schema) || isUnionLike(schema)) return schema.options.slice(0, 1).map(sketch).join("");
  if (isArrayLike(schema)) return `[${sketch(fieldOf(schema.item))}]`;
  return choicesOf(schema)[0] ?? PLAIN[schema.type] ?? "{}";
}

const WORDS: Record<string, string> = { string: "text", boolean: "true or false" };

/** What a schema asks for, in words that follow "must be". */
export const asked = (schema: Any): string => {
  if (isTold(schema)) return schema.told.replace("{uuid}", () => crypto.randomUUID());
  if (isVariantLike(schema) || isUnionLike(schema)) return either(schema.options.map(sketch));
  if (isArrayLike(schema)) return `a list of ${asked(fieldOf(schema.item))}`;
  if (isMapLike(schema)) return `an object with ${asked(schema.map.value)} under each name`;
  if (isObjectLike(schema)) return objectSketch(schema);
  return either(choicesOf(schema)) || String(WORDS[schema.type]);
};

/** The names of the fields of an object. One that may be left out has a question mark. */
export const fieldsOf = ({ entries }: ObjectLike): string[] => Object.entries(entries).map(([name, schema]) => (isRequired(schema) ? name : `${name}?`));

