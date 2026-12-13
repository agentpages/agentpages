import { ajvSchemaCompiler, type CompiledSchema } from "@agentpages/server";
import { expect, test, vi } from "vitest";

const compiled = (schema: Record<string, unknown>): CompiledSchema => {
  const result = ajvSchemaCompiler.compile(schema);
  if ("issues" in result) throw new Error(result.issues[0].message);
  return result;
};

/** What is wrong with a schema, each problem as its place and its words. */
const wrongWith = (schema: Record<string, unknown>): unknown[] => {
  const result = ajvSchemaCompiler.compile(schema);
  return "issues" in result ? result.issues.map(({ path = [], message }) => [path.join("."), message]) : [];
};

test("[TYPES-14] a compiled schema says what is wrong with data, and where", () => {
  const task = compiled({
    type: "object",
    required: ["title"],
    properties: { title: { type: "string" }, tags: { type: "array", items: { type: "number" } }, owner: { const: "alice" } },
  });

  expect(task.check({ title: "Write", tags: [1, 2], owner: "alice" })).toStrictEqual([]);
  expect(task.check({ tags: [1, "eleven"], owner: "mallory" })).toStrictEqual([
    { message: "missing. The schema of the collection asks for it.", path: ["title"] },
    { message: 'must be a number, not the text "eleven".', path: ["tags", 1] },
    { message: 'must be "alice", not the text "mallory".', path: ["owner"] },
  ]);
  expect(task.check("words")).toStrictEqual([{ message: 'must be an object, not the text "words".', path: [] }]);
});

test("[TYPES-14] each way to miss a schema is said in words", () => {
  const cases: [Record<string, unknown>, unknown, string][] = [
    [{ type: ["string", "null"] }, 7, "must be text or nothing (null), not 7."],
    [{ type: "integer" }, 1.5, "must be a whole number, not 1.5."],
    [{ type: "boolean" }, "yes", 'must be true or false, not the text "yes".'],
    [{ type: "array" }, {}, "must be a list, not an empty object."],
    [{ enum: ["open", 7] }, "shut", 'must be one of "open", 7, not the text "shut".'],
    [{ minLength: 2 }, "a", 'must have at least 2 characters, not the text "a".'],
    [{ maxLength: 2 }, "abc", 'must have at most 2 characters, not the text "abc".'],
    [{ minItems: 2 }, [], "must have at least 2 items, not an empty list."],
    [{ maxItems: 1 }, [1, 2], "must have at most 1 items, not a list."],
    [{ minProperties: 1 }, {}, "must have at least 1 fields, not an empty object."],
    [{ maxProperties: 1 }, { a: 1, b: 2 }, "must have at most 1 fields, not an object with a, b."],
    [{ minimum: 2 }, 1, "must be at least 2, not 1."],
    [{ maximum: 2 }, 3, "must be at most 2, not 3."],
    [{ exclusiveMinimum: 2 }, 2, "must be more than 2, not 2."],
    [{ exclusiveMaximum: 2 }, 2, "must be less than 2, not 2."],
    [{ multipleOf: 5 }, 7, "must be a multiple of 5, not 7."],
    [{ pattern: "^a" }, "b", 'must be text that fits the pattern ^a, not the text "b".'],
    [{ uniqueItems: true }, [1, 1], "must not have the same item twice, as at 0 and 1, not a list."],
    [{ contains: { type: "null" } }, [1], 'does not fit what the schema of the collection says with contains: {"type":"null"}, not a list.'],
  ];

  expect(cases.map(([schema, data]) => compiled(schema).check(data).at(-1)?.message)).toStrictEqual(cases.map(([, , words]) => words));
});

test("[TYPES-14] a place in a list is a number, and a field with digits in its name is text", () => {
  const texts = compiled({ additionalProperties: { items: { type: "string" } } });

  expect(texts.check({ "1st": [...Array.from({ length: 10 }, String), 10], day1: [1] }).map(({ path }) => path)).toStrictEqual([
    ["1st", 10],
    ["day1", 0],
  ]);
});

test("[TYPES-14] what a long part of a schema says is cut short", () => {
  const found = compiled({ contains: { const: "a".repeat(1000) } }).check([1]);

  expect(found.at(-1)?.message).toBe(`does not fit what the schema of the collection says with contains: {"const":"${"a".repeat(290)}, not a list.`);
});

test("[TYPES-14] a field that the schema does not have is named, with the one it is like", () => {
  const strict = compiled({ properties: { title: {}, done: {} }, additionalProperties: false });

  expect(strict.check({ titel: "Plan", "a/b": 1 })).toStrictEqual([
    { path: ["titel"], message: "there is no such field. Did you mean title?" },
    { path: ["a/b"], message: "there is no such field. There are: title, done." },
  ]);
  expect(compiled({ additionalProperties: false }).check({ a: 1 })).toStrictEqual([{ path: ["a"], message: "there is no such field. There are none." }]);
  expect(compiled({ properties: { "a/b~c": { type: "string" } } }).check({ "a/b~c": 1 })).toStrictEqual([{ path: ["a/b~c"], message: "must be text, not 1." }]);
});

test("[TYPES-14] a schema that is not valid JSON Schema 2020-12 is told every place that is wrong", () => {
  const types = '"array", "boolean", "integer", "null", "number", "object", "string"';

  expect(wrongWith({ type: "text", minimum: "1", properties: { a: { maxLength: -1 } } })).toStrictEqual(
    expect.arrayContaining([
      ["type", `must be one of ${types}, not the text "text".`],
      ["minimum", 'must be a number, not the text "1".'],
      ["properties.a.maxLength", "must be at least 0, not -1."],
    ]),
  );
  expect(wrongWith({ properties: [] })).toStrictEqual([["properties", "must be an object, not an empty list."]]);
  expect(wrongWith({ notAKeyword: true })).toStrictEqual([["", '"notAKeyword" is no keyword of JSON Schema 2020-12. Leave it out, or say it in a description.']]);
  expect(wrongWith({ type: "string", pattern: "(" })).toStrictEqual([["", "this is no JSON Schema 2020-12 that stands alone: SyntaxError: Invalid regular expression: /(/u: Unterminated group."]]);
  expect(wrongWith({ if: {} })).toStrictEqual([["", 'this is no JSON Schema 2020-12 that stands alone: "if" without "then" and "else" is ignored.']]);
});

const lost = (name: string): unknown[] => [["", `$ref names ${name}, which is not in this schema. Put it under $defs, and name it as #/$defs/<name>.`]];

test("[TYPES-14] a schema that refers to anything outside itself is a problem, another schema of the same type included", () => {
  const address = { $id: "https://schemas.example/address", type: "string" };

  expect(wrongWith(address)).toStrictEqual([]);
  expect(wrongWith({ $ref: "https://schemas.example/address" })).toStrictEqual(lost("https://schemas.example/address"));
  expect(wrongWith({ properties: { home: { $ref: "address" } } })).toStrictEqual(lost("address"));
  expect(compiled({ $defs: { name: { type: "string" } }, $ref: "#/$defs/name" }).check(7)).toStrictEqual([{ message: "must be text, not 7.", path: [] }]);
});

test("[TYPES-14] a schema that is valid is accepted as it is, and nothing is written to the console", () => {
  const written = vi.spyOn(console, "warn");
  const lenient = [
    { properties: { title: {} }, required: ["missing"] },
    { type: "array", prefixItems: [{ type: "number" }] },
    { type: ["string", "null"], minLength: 1 },
    { type: "string", format: "email" },
    { type: "string", format: "a format nobody defined" },
  ];

  expect(lenient.map((schema) => compiled(schema).check("not an email"))).toStrictEqual([[], [{ message: 'must be a list, not the text "not an email".', path: [] }], [], [], []]);
  expect(written).not.toHaveBeenCalled();
});
