import {
  CapabilitySchema,
  type Feature,
  FEATURES,
  hasFeature,
  isFeature,
  METHOD_SCHEMAS,
  TOOL_SCHEMAS,
  toolName,
  TOOLS,
  validate,
} from "@agentpages/protocol";
import { expect, test } from "vitest";
import * as fc from "fast-check";
import { RULES } from "./support/rules.ts";
import { capabilityExample, methodRows, spec } from "./support/spec.ts";
import { methodToolRows, parsed, subject, SUBJECTS, verdict } from "./support/subjects.ts";
import { isObject } from "./support/json.ts";
import { near, type Path, type Shape, withChange } from "./support/values.ts";

const STORE_METHODS = [
  "agentpages/state/get",
  "agentpages/state/list",
  "agentpages/state/commit",
  "agentpages/state/commits",
  "agentpages/state/history",
  "agentpages/files/put",
  "agentpages/files/get",
  "agentpages/files/list",
  "agentpages/files/delete",
] as const;

const listedToolNames: string[] = (/replaces `\/` with `_`: (.+)\. `\[TOOLS-1\]`/u.exec(spec)?.[1] ?? "")
  .replaceAll("`", "")
  .split(", ");

test("[TOOLS-1] the tool of a state or files method drops agentpages/ and replaces / with _", () => {
  const stateAndFiles = methodRows.filter((row) => /^4\.[14] /u.test(row.section)).map((row) => row.name);

  expect(STORE_METHODS).toStrictEqual(stateAndFiles);
  expect(STORE_METHODS.map(toolName)).toStrictEqual(listedToolNames);
  expect(STORE_METHODS.map(toolName)).toStrictEqual(methodToolRows.map((row) => row.name));
  expect(Object.keys(TOOLS)).toStrictEqual(expect.arrayContaining(listedToolNames));
});

const withPageId = (params: unknown, pageId: unknown): unknown => (isObject(params) ? { ...params, pageId } : params);

test.each(STORE_METHODS)("[TOOLS-1] the tool of %s takes the params of the method plus pageId and returns the same result", (method) => {
  const tool = TOOL_SCHEMAS[toolName(method)];
  const params = subject(`${toolName(method)} params`);
  const named = subject(`${method} params`).shape.fields.map((field) => field.name);
  const result = subject(`${method} result`);
  const calls = fc.record({ input: near(params.shape), pageId: RULES.uuid.near, output: near(result.shape) });

  fc.assert(
    fc.property(calls, ({ input, pageId, output }) => {
      expect(verdict(tool.params, withPageId(input, pageId))).toBe(params.shape.accepts(withPageId(input, pageId)));
      expect(verdict(tool.result, output)).toBe(verdict(METHOD_SCHEMAS[method].result, output));
    }),
  );
  expect(params.shape.fields.map((field) => field.name)).toStrictEqual([...named, "pageId"]);
});

const without = (capability: unknown, feature: Feature): unknown =>
  withChange(capability, { path: [feature], replacement: null, remove: true });

/** The features of a capability the package validated, or nothing when it rejected it. */
const availableIn = (advertised: unknown): Feature[] => {
  const capability = validate(CapabilitySchema, advertised);
  if (!capability.ok) throw new Error("The spec's example with some features left out is a capability.");
  return FEATURES.filter((feature) => hasFeature(capability.value, feature));
};

test("[EXT-3] a feature is available exactly when its key is present", () => {
  fc.assert(
    fc.property(fc.subarray([...FEATURES]), (absent) => {
      const advertised = absent.reduce(without, capabilityExample);

      expect(availableIn(advertised)).toStrictEqual(FEATURES.filter((feature) => !absent.includes(feature)));
    }),
  );
});

test("[EXT-3] state, identity, files, presence and render are the features", () => {
  expect(/- (.+) are features\./u.exec(spec)?.[1]?.replaceAll("`", "").split(/, | and /u)).toStrictEqual([...FEATURES]);
  expect(FEATURES.every(isFeature)).toBe(true);
  expect(isFeature("camera")).toBe(false);
});

const unknownFields = fc.dictionary(fc.string().map((name) => `x-${name}`), fc.jsonValue(), { minKeys: 1, maxKeys: 2 });

interface Unknowns {
  shape: Shape;
  extra: Record<string, unknown>;
}

const optionFor = (shape: Shape, value: unknown): Shape =>
  shape.options?.find((option) => option.accepts(value)) ?? shape;

const shapeUnder = (shape: Shape, name: string): Shape =>
  shape.fields.find((field) => field.name === name)?.shape ?? shape.item ?? shape;

const isInput = ({ shape }: { shape: Shape }): boolean => shape.closed === true;

const OPEN = SUBJECTS.filter((candidate) => !isInput(candidate));

const INPUTS = SUBJECTS.filter(isInput);

/** `value` with fields the spec does not know added to every object the shape declares. */
const withUnknownFields = (value: unknown, { shape, extra }: Unknowns): unknown => {
  const chosen = optionFor(shape, value);
  if (Array.isArray(value)) {
    return value.map((item: unknown) => withUnknownFields(item, { shape: chosen.item ?? chosen, extra }));
  }
  if (!isObject(value)) return value;
  const known = Object.entries(value).map(([name, child]) => [
    name,
    withUnknownFields(child, { shape: shapeUnder(chosen, name), extra }),
  ]);
  return { ...Object.fromEntries(known), ...(chosen.kind === "object" && chosen.closed !== true ? extra : {}) };
};

test.each(OPEN)("[VER-1] fields the spec does not know never change whether $name is valid", ({ shape, schema }) => {
  fc.assert(
    fc.property(near(shape), unknownFields, (value, extra) => {
      expect(verdict(schema, withUnknownFields(value, { shape, extra }))).toBe(verdict(schema, value));
    }),
  );
});

test.each(OPEN)("[VER-1] fields the spec does not know are left out of a validated $name", ({ shape, schema }) => {
  fc.assert(
    fc.property(shape.valid, unknownFields, (value, extra) => {
      expect(parsed(schema, withUnknownFields(value, { shape, extra }))).toEqual(value);
    }),
  );
});

const under = (key: string | number, path: Path): Path => [key, ...path];

/** The places of the objects of a value which a tool takes as it is declared. */
const objectsIn = (value: unknown, shape: Shape): Path[] => {
  const chosen = optionFor(shape, value);
  if (Array.isArray(value)) return value.flatMap((item: unknown, at) => objectsIn(item, chosen.item ?? chosen).map((path) => under(at, path)));
  if (!isObject(value)) return [];
  const inside = Object.entries(value).flatMap(([name, child]) => objectsIn(child, shapeUnder(chosen, name)).map((path) => under(name, path)));
  return chosen.kind === "object" ? [[], ...inside] : inside;
};

test.each(INPUTS)("[STORE-9] $name are refused for a field the tool does not have, at any depth, by its name", ({ shape, schema }) => {
  const cases = shape.valid.chain((value) => fc.tuple(fc.constant(value), fc.constantFrom(...objectsIn(value, shape))));

  fc.assert(
    fc.property(cases, ([value, path]) => {
      const checked = validate(schema, withChange(value, { path: [...path, "zzyzx"], replacement: 1, remove: false }));

      expect(checked).toMatchObject({ ok: false, issues: [{ path: [...path, "zzyzx"], message: expect.stringMatching(/^there is no such field/u) as unknown }] });
    }),
  );
});
