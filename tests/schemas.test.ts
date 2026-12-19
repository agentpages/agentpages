import { HOST_OPERATION_SCHEMAS, METHOD_SCHEMAS, type Schema, toolInputSchema, validate } from "@agentpages/protocol";
import * as fc from "fast-check";
import { expect, test } from "vitest";
import { isObject } from "./support/json.ts";
import { shapeOfType } from "./support/shapes.ts";
import { hostRows, methodRows, notificationRows, numberIn, spec, toolRows } from "./support/spec.ts";
import {
  inputSchemaVerdict,
  methodToolRows,
  notificationExample,
  parsed,
  subject,
  SUBJECTS,
  TOOL_NAMES,
  verdict,
} from "./support/subjects.ts";
import { near, withChange } from "./support/values.ts";

/** A map keyed by id is a plain object in JSON Schema, which cannot say what its keys and values are. */
const HAS_ID_KEYED_MAPS = new Set(["types_publish"]);

/** Bytes are a string in JSON Schema, which says that it holds base64 and not that the base64 is canonical. */
const HAS_BYTES = new Set(["files_put", "state_commit"]);

/** The ops of a document, deck or board are one object in JSON Schema, which lists the fields of all ops together. */
const HAS_OPS_AS_ONE = new Set(["doc_edit", "deck_edit", "board_edit"]);

/** That a domain is an origin is told when one is not, and is no part of the listing. */
const HAS_ORIGINS = new Set(["pages_publish"]);

const exact = TOOL_NAMES.filter((tool) => !HAS_ORIGINS.has(tool) && !HAS_ID_KEYED_MAPS.has(tool) && !HAS_BYTES.has(tool) && !HAS_OPS_AS_ONE.has(tool));

const standalone = ["TypeInfo", "LogRecord", "Capability", ...notificationExample.map((name) => `${String(name)} params`), ...notificationRows.map(({ name }) => `${name} params`)];

test("[PKG-1] every method, notification, tool and host operation of the spec has a schema", () => {
  const exchanges = [...methodRows, ...toolRows, ...methodToolRows, ...hostRows].flatMap((row) => [
    `${row.name} params`,
    `${row.name} result`,
  ]);

  expect(new Set(SUBJECTS.map((candidate) => candidate.name))).toStrictEqual(new Set([...standalone, ...exchanges]));
  expect(SUBJECTS).toHaveLength(standalone.length + exchanges.length);
});

test.each(SUBJECTS)("[PKG-1] the schema of $name accepts exactly what the spec declares", ({ shape, schema }) => {
  fc.assert(
    fc.property(near(shape), (value) => {
      expect(verdict(schema, value)).toBe(shape.accepts(value));
    }),
  );
});

test.each(SUBJECTS)("[PKG-1] the schema of $name returns a valid value as it was given", ({ shape, schema }) => {
  fc.assert(
    fc.property(shape.valid, (value) => {
      expect(parsed(schema, structuredClone(value))).toEqual(value);
    }),
  );
});

test.each(exact)("[PKG-1] the input schema of %s accepts exactly what the spec declares", (tool) => {
  const { shape } = subject(`${tool} params`);
  const accepts = inputSchemaVerdict(tool);

  fc.assert(
    fc.property(near(shape), (value) => {
      expect(accepts(value)).toBe(shape.accepts(value));
    }),
  );
});

test.each(TOOL_NAMES)("[PKG-1] the input schema of %s is JSON Schema 2020-12 and accepts every valid input", (tool) => {
  const { shape } = subject(`${tool} params`);
  const accepts = inputSchemaVerdict(tool);

  expect(toolInputSchema(tool)).not.toHaveProperty("$schema");
  fc.assert(
    fc.property(shape.valid, (value) => {
      expect(accepts(value)).toBe(true);
    }),
  );
});

interface Listed {
  value: unknown;
  item: unknown;
  count: number;
}

/** A valid result of a tool, a valid item for one of its lists, and how many of that item to put there. */
const listed = (result: string, item: string) => (counts: number[]): fc.Arbitrary<Listed> =>
  fc.record({
    value: subject(result).shape.valid,
    item: shapeOfType(item).valid,
    count: fc.constantFrom(...counts),
  });

const withList = ({ value, item, count }: Listed, field: string): unknown =>
  withChange(value, { path: [field], replacement: Array.from({ length: count }, () => item), remove: false });

test("[COMMENTS-4] a thread has at least one entry", () => {
  const { schema } = subject("comments_reply result");

  fc.assert(
    fc.property(listed("comments_reply result", "Entry")([0, 1, 2]), (thread) => {
      expect(verdict(schema, withList(thread, "entries"))).toBe(thread.count >= 1);
    }),
  );
});

test("[PKG-1] a render returns no more diagnostics than the spec allows", () => {
  const most = numberIn(/At most (\d+) diagnostics are returned/u);
  const { schema } = subject("pages_render result");

  fc.assert(
    fc.property(listed("pages_render result", "Diagnostic")([0, most - 1, most, most + 1]), (render) => {
      expect(verdict(schema, withList(render, "diagnostics"))).toBe(render.count <= most);
    }),
  );
});

test("[VIEW-11] [RENDER-33] a view reports on no more parts, and no more of each, than the spec allows", () => {
  const { schema } = subject("agentpages/view/inspect result");
  const report = { part: "s1", findings: [], truncated: false };
  const finding = { kind: "empty", elements: [{ id: "t1", box: { x: -1, y: 0, width: 1, height: 1 } }] };
  const reporting = (reports: number, findings: number): boolean =>
    verdict(schema, { seq: 1, parts: [], reports: Array.from({ length: reports }, () => ({ ...report, findings: Array.from({ length: findings }, () => finding) })) });

  expect([reporting(100, 0), reporting(101, 0), reporting(1, 20), reporting(1, 21)]).toStrictEqual([true, false, true, false]);
});

test("[VIEW-21] a page is laid out on no more sheets, and no larger ones, than the spec allows", () => {
  const { schema } = subject("agentpages/view/print result");
  const laidOut = { seq: 1, parts: [], sheets: ["s1"], sheet: { width: 4096, height: 1 }, losses: [] };
  const accepts = (other: object): boolean => verdict(schema, { ...laidOut, ...other });
  const sheets = Array.from({ length: 1001 }, (_, at) => `s${at}`);
  const others = [{ sheets: sheets.slice(1) }, { sheets }, { sheet: { width: 4097, height: 1 } }, { sheet: { width: 1, height: 0 } }];

  expect([{}, ...others].map(accepts)).toStrictEqual([true, true, false, false, false]);
});

test("[RENDER-33] a colour of a finding is six digits after a #, and nothing more", () => {
  const { schema } = subject("agentpages/view/inspect result");
  const accepts = (color: string): boolean =>
    verdict(schema, { seq: 1, parts: [], reports: [{ part: "s1", findings: [{ kind: "contrast", elements: [{ id: "t1", box: { x: 0, y: 0, width: 1, height: 1 } }], ratio: 2, least: 3, color, behind: "#ffffff" }], truncated: false }] });

  expect(["#0a1b2c", "a#0a1b2c", "#0a1b2cd"].map(accepts)).toStrictEqual([true, false, false]);
});

const OP_ID = "0b1f4c7e-52a9-4d38-8e6f-a1c2d3e4f5a6";

test("[PKG-1] an input schema says that document data and a map of collections are objects", () => {
  const commit = inputSchemaVerdict("state_commit");
  const publish = inputSchemaVerdict("types_publish");
  const type = subject("types_publish params").shape.valid;

  fc.assert(
    fc.property(type, fc.constantFrom<unknown>(null, [], "{}", 1, {}), (params, data) => {
      const ops = [{ op: "put", collection: "tasks", id: "one", data }];

      expect(commit({ scope: "page", opId: OP_ID, pageId: OP_ID, ops })).toBe(isObject(data));
      expect(publish(withChange(params, { path: ["collections"], replacement: data, remove: false }))).toBe(isObject(data));
    }),
  );
});

test("[COMMON-8] an input schema says that a blob is a string of base64, and leaves its canonical form to the Store", () => {
  const put = inputSchemaVerdict("files_put");
  const params = { opId: OP_ID, pageId: OP_ID, id: "a", name: "a", mimeType: "a/b" };

  expect(toolInputSchema("files_put")).toMatchObject({ properties: { blob: { type: "string", contentEncoding: "base64" } } });
  expect(["AA==", "AB==", 7, null].map((blob) => put({ ...params, blob }))).toStrictEqual([true, true, false, false]);
});

test.each(TOOL_NAMES)("[STORE-1] the input schema of %s is one object, as MCP asks of a tool, with no schema combined at its top", (tool) => {
  const schema = toolInputSchema(tool);

  expect(schema.type).toBe("object");
  expect(new Set(["$defs", ...Object.keys(schema)])).toStrictEqual(new Set(["$defs", "additionalProperties", "properties", "required", "type"]));
});

/** The fields that the spec declares of a type, with `?` after those that may be left out. */
const fieldsOf = (type: string): string[] => [...String(spec.split(`type ${type} = {`)[1]?.split("};")[0]).matchAll(/(\w+\??): /gu)].map(([, field = ""]) => field);

/** The fields of each op of `DocOp`, as the spec declares it, with `?` after those an op may leave out. */
const declared = new Map(
  [...spec.slice(spec.indexOf("type DocOp ="), spec.indexOf("type DocView =")).matchAll(/^ {2}\| \{ op: "(?<op>\w+)"; (?<fields>.+?) \}(?<more>.*)$/gmu)].map(({ groups }) => [String(groups?.op), [...String(groups?.fields).split("; ").map((field) => field.replace(/:.*/u, "")), ...[...String(groups?.more).matchAll(/\w+/gu)].flatMap(([type]) => fieldsOf(type))]]),
);

const opsListed = toolInputSchema("doc_edit").properties;

const plain = (field: string): string => field.replace("?", "");

test("[PROSE-32] the ops of doc_edit are listed as one object, with every field of every op once and no other", () => {
  const fields = [...declared.values()].flat().map(plain);

  expect(opsListed).toMatchObject({ ops: { type: "array", items: { type: "object", required: ["op"], additionalProperties: false } } });
  expect(opsListed).toHaveProperty("ops.items.properties.op.enum", [...declared.keys()]);
  expect(opsListed).toHaveProperty("ops.items.properties", Object.fromEntries(["op", ...fields].map((field) => [field, expect.any(Object) as unknown])));
});

test("[PROSE-32] the op of doc_edit names the fields that go with each, and those it may leave out", () => {
  const signatures = [...declared].map(([op, fields]) => `${op}: ${fields.join(", ")}`);

  expect(opsListed).toHaveProperty("ops.items.properties.op.description", `The fields of each: ${signatures.join("; ")}.`);
});

test("[STORE-1] a part that an input schema has more than once is in its $defs", () => {
  expect(TOOL_NAMES.filter((tool) => "$defs" in toolInputSchema(tool))).toStrictEqual(["doc_edit"]);
  expect(JSON.stringify(toolInputSchema("doc_edit")).split("Words of one block")).toHaveLength(2);
});

const EXCHANGES: [string, Record<string, { params: Schema<unknown> }>][] = [
  ["host operation", HOST_OPERATION_SCHEMAS],
  ["method", METHOD_SCHEMAS],
];

const PARAMS = EXCHANGES.flatMap(([kind, schemas]) => Object.entries(schemas).map(([name, { params }]): [string, Schema<unknown>] => [`${kind} ${name}`, params]));

/** The params that start with a field which is not required: these refuse what is no JSON object before anything else. */
const PAGED_FIRST = new Set(["method agentpages/files/list", "method agentpages/identity/get"]);

/** The params whose first object has only fields that are not required, or that have more than one form: an array passes it and fails the next check. */
const ARRAY_REFUSED = new Set([...PAGED_FIRST, "host operation comments_list", "method agentpages/view/print"]);

const firstIssue = (schema: Schema<unknown>, input: unknown): unknown => {
  const checked = validate(schema, input);
  return checked.ok ? "valid" : checked.issues[0];
};

const NO_JSON_OBJECT = { message: "Expected a JSON object", path: [] };

test.each(PARAMS)("[COMMON-9] the params of the %s refuse what is no object with the first issue they always had", (name, schema) => {
  const flat = [null, 1, "x"].map((input) => firstIssue(schema, input));
  const array = firstIssue(schema, []);

  expect(flat).toStrictEqual(flat.map(() => [{ message: "Expected Object", path: [] }, NO_JSON_OBJECT][Number(PAGED_FIRST.has(name))]));
  expect([array].filter((issue) => JSON.stringify(issue) === JSON.stringify(NO_JSON_OBJECT))).toHaveLength(Number(ARRAY_REFUSED.has(name)));
  expect(array).toMatchObject({ message: expect.stringMatching(/^Expected (?:a JSON object|"[A-Za-z]+")$/u) as unknown });
});
