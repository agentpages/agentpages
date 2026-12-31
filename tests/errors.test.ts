import {
  ERROR_NAMES,
  type ErrorName,
  failure,
  type FailureInput,
  FailureSchema,
  fromJsonRpcError,
  ID_PATTERN,
  invalidParams,
  METHOD_NOT_FOUND,
  LogRecordSchema,
  METHOD_SCHEMAS,
  type Schema,
  toJsonRpcError,
  toToolError,
  validate,
} from "@agentpages/protocol";
import * as fc from "fast-check";
import { expect, test } from "vitest";
import { RESERVED_FORMATS, RULES } from "./support/rules.ts";
import { shapeOfType } from "./support/shapes.ts";
import { errorRows } from "./support/spec.ts";
import { subject, SUBJECTS, verdict } from "./support/subjects.ts";
import { withChange, withReplacement } from "./support/values.ts";

const REQUEST = { requestId: "request-1", message: "What was wrong." };

const OP_ID = "0b1f4c7e-52a9-4d38-8e6f-a1c2d3e4f5a6";

const COMMIT = subject("agentpages/state/commit params").schema;

const TOOL_COMMIT = subject("state_commit params").schema;

const inputOf = (error: ErrorName): FailureInput =>
  error === "RateLimited" ? { ...REQUEST, error, retryAfterMs: 1500 } : { ...REQUEST, error };

interface Detail {
  requestId: string;
  message: string;
  retryAfterMs: number;
  opIndex?: number;
}

const details: fc.Arbitrary<Detail> = fc.record(
  { requestId: RULES.id.valid.map(String), message: fc.string(), opIndex: fc.nat(), retryAfterMs: fc.nat() },
  { requiredKeys: ["requestId", "message", "retryAfterMs"] },
);

const detailed = ([error, detail]: [ErrorName, Detail]): FailureInput =>
  error === "RateLimited" ? { ...detail, error } : { ...detail, error };

const inputs: fc.Arbitrary<FailureInput> = fc.tuple(fc.constantFrom(...ERROR_NAMES), details).map(detailed);

const rowOf = (error: string): (typeof errorRows)[number] => {
  const row = errorRows.find((candidate) => candidate.name === error);
  if (row === undefined) throw new Error(`The spec's table has no ${error}.`);
  return row;
};

const rejected = (schema: Schema<unknown>, params: unknown): ReturnType<typeof invalidParams> => {
  const result = validate(schema, params);
  if (result.ok) throw new Error("These params are valid.");
  return invalidParams({ requestId: REQUEST.requestId, issues: result.issues });
};

/** The JSON-RPC error of a failure, with its `data` changed. */
const wireError = (error: ErrorName, change: object): unknown => {
  const sent = toJsonRpcError(failure(inputOf(error)));
  return { ...sent, data: { ...sent.data, ...change } };
};

test.each(ERROR_NAMES)("[ERR-2] a %s failure is retryable exactly when the table says so", (error) => {
  const { retryable } = rowOf(error);

  expect(failure(inputOf(error)).retryable).toBe(retryable);
  expect(toJsonRpcError(failure(inputOf(error))).data.retryable).toBe(retryable);
  expect(toToolError(failure(inputOf(error))).structuredContent.retryable).toBe(retryable);
});

test.each(ERROR_NAMES)("[ERR-2] a %s failure whose retryable contradicts the table is not one", (error) => {
  const { retryable } = rowOf(error);

  expect(verdict(FailureSchema, { ...failure(inputOf(error)), retryable })).toBe(true);
  expect(verdict(FailureSchema, { ...failure(inputOf(error)), retryable: !retryable })).toBe(false);
  expect(fromJsonRpcError(wireError(error, { retryable }))).toStrictEqual(failure(inputOf(error)));
  expect(fromJsonRpcError(wireError(error, { retryable: !retryable }))).toBeUndefined();
});

test("[ERR-3] the message of invalid params names the field that is wrong", () => {
  expect(rejected(TOOL_COMMIT, { scope: "nobody", opId: OP_ID, pageId: OP_ID, ops: [{ op: "delete", collection: "tasks", id: "a" }] })).toStrictEqual({
    error: "InvalidParams",
    requestId: REQUEST.requestId,
    message: 'scope: must be "page", which every viewer shares, or "viewer", which is private to one, not the text "nobody".',
    retryable: false,
  });
  expect(rejected(TOOL_COMMIT, null).message).toMatch(/^The input: must be \{ "scope": "page", /u);
});

test("[ERR-3] the message says what is allowed of a number, a map and a JSON object, and what came", () => {
  const { schema, shape } = subject("types_publish params");
  const type = fc.sample(shape.valid, 1)[0];
  const refusal = (path: string[], replacement: unknown): string => rejected(schema, withChange(type, { path, replacement, remove: false })).message;
  const version = "baseVersion: must be a whole number: 0 for a new type, or the version the type has, not";

  expect(refusal(["baseVersion"], 0.5)).toBe(`${version} 0.5.`);
  expect(refusal(["baseVersion"], -1)).toBe(`${version} -1.`);
  expect(refusal(["baseVersion"], "2")).toBe(`${version} the text "2".`);
  expect(RESERVED_FORMATS.map((format) => refusal(["exports"], { [format]: { title: "a", mimeType: "a/b", extension: "a" } }))).toStrictEqual(
    RESERVED_FORMATS.map((format) => `exports.${format}: this name must be 1 to 128 letters, digits, _ or -, and not "pdf" or "png", which every page has already.`),
  );
  expect(refusal(["collections"], { tasks: { schema: [] } })).toBe("collections.tasks.schema: must be a JSON object, not an empty list.");
  expect(refusal(["collections"], [])).toBe("collections: must be a JSON object, not an empty list.");
  expect(refusal(["collections"], "{}")).toMatch(/not a text that holds JSON\. Send the JSON itself\.$/u);
});

test("[ERR-3] the message names every problem at once, up to 20", () => {
  const ops = Array.from({ length: 25 }, () => ({ op: "delete", collection: "tasks", id: "a b" }));
  const lines = rejected(TOOL_COMMIT, { scope: "page", opId: OP_ID, pageId: OP_ID, ops }).message.split("\n- ");
  const two = rejected(TOOL_COMMIT, { scope: "page", opId: OP_ID, ops: [{ op: "delete", collection: "tasks" }] });

  expect(lines).toHaveLength(22);
  expect(lines.slice(0, 2)).toStrictEqual(["Nothing was done. Put these 25 right and call again:", 'ops[0].id: must be 1 to 128 letters, digits, _ or -, not the text "a b".']);
  expect(lines.slice(-1)).toStrictEqual(["and 5 more"]);
  expect(rejected(TOOL_COMMIT, { scope: "page", opId: OP_ID, pageId: OP_ID, ops: ops.slice(5) }).message.split("\n- ")).toHaveLength(21);
  expect(two.message.split("\n- ").map((line) => line.split(":")[0])).toStrictEqual(["Nothing was done. Put these 2 right and call again", "pageId", "ops[0].id"]);
  expect(two.opIndex).toBe(0);
});

test("[ERR-3] the message names the day of a timestamp that is wrong", () => {
  const record = fc.sample(subject("LogRecord").shape.valid, 1)[0];
  const dated = withChange(record, { path: ["at"], replacement: "2023-02-29T00:00:00.000Z", remove: false });

  expect(rejected(LogRecordSchema, dated).message).toBe("at: Expected a day that exists");
});

test("[ERR-3] an issue without a path is about the params as a whole", () => {
  expect(invalidParams({ requestId: REQUEST.requestId, issues: [{ message: "Expected a request" }] })).toStrictEqual({
    error: "InvalidParams",
    requestId: REQUEST.requestId,
    message: "The input: Expected a request",
    retryable: false,
  });
});

test("[PKG-2] a schema is a Standard Schema that says where each issue is", () => {
  const standard = METHOD_SCHEMAS["agentpages/state/commit"].params["~standard"];
  const params = { scope: "page", opId: OP_ID, ops: [{ op: "delete", collection: "tasks", id: "" }] };
  const issues = [{ message: `Expected ${String(ID_PATTERN)}`, path: ["ops", 0, "id"] }];

  expect(standard).toStrictEqual({ version: 1, vendor: "agentpages", validate: expect.any(Function) as unknown });
  expect(standard.validate({ ...params, ops: [] })).toStrictEqual({ value: { ...params, ops: [] } });
  expect(standard.validate(params)).toStrictEqual({ issues });
  expect(validate(COMMIT, params)).toStrictEqual({ ok: false, issues });
});

const isLong = (message: string): boolean => message.includes("s".repeat(61)) || message.includes("k".repeat(61)) || message.split("\n").some((line) => line.length > 600);

test("[ERR-3] the message repeats no more than 60 characters of a value or a name that was sent", () => {
  const sent = `secret-${"s".repeat(100_000)}`;
  const requests = fc.constantFrom(...SUBJECTS).chain(({ schema, shape }) =>
    fc.tuple(fc.constant(schema), withReplacement(shape, sent), withReplacement(shape, { ["k".repeat(1000)]: sent })),
  );

  fc.assert(
    fc.property(requests, ([schema, ...changed]) => {
      const messages = changed.filter((value) => !verdict(schema, value)).map((value) => rejected(schema, value).message);

      expect(messages.filter(isLong)).toStrictEqual([]);
    }),
  );
});

test("[ERR-3] opIndex is the position of the failing op in a commit", () => {
  const commits = fc.record({ ops: fc.array(shapeOfType("Op").valid, { minLength: 1 }), opId: RULES.uuid.valid, at: fc.nat(), bad: RULES.id.near });

  fc.assert(
    fc.property(commits, ({ ops, opId, at, bad }) => {
      fc.pre(!RULES.id.accepts(bad));
      const opIndex = at % (ops.length + 1);
      const failing = { op: "delete", collection: "tasks", id: bad };
      const params = { scope: "page", opId, ops: [...ops.slice(0, opIndex), failing, ...ops.slice(opIndex)] };

      expect(rejected(COMMIT, params)).toMatchObject({ opIndex, message: expect.stringContaining(`ops[${opIndex}].id: `) as unknown });
    }),
  );
});

test("[ERR-3] opIndex is absent when no op is at fault", () => {
  const list = METHOD_SCHEMAS["agentpages/state/list"].result;

  expect(rejected(COMMIT, { scope: "page", opId: "", ops: [] })).not.toHaveProperty("opIndex");
  expect(rejected(COMMIT, { scope: "page", opId: OP_ID, ops: "none" })).toStrictEqual({
    error: "InvalidParams",
    requestId: REQUEST.requestId,
    message: "ops: Expected Array",
    retryable: false,
  });
  expect(rejected(list, { documents: [null], seq: 1 })).not.toHaveProperty("opIndex");
});

test.each(ERROR_NAMES)("[STORE-3] a failed tool call returns isError with { error: %s } & ErrorData, and its message as text", (error) => {
  const failed = { ...inputOf(error), retryable: rowOf(error).retryable };
  const result = toToolError(failure(inputOf(error)));

  expect(result).toStrictEqual({ isError: true, structuredContent: failed, content: [{ type: "text", text: REQUEST.message }] });
  expect(verdict(FailureSchema, result.structuredContent)).toBe(true);
});

test("[STORE-3] the text of a failed tool call has what is there now after the message", () => {
  const result = toToolError(failure({ ...REQUEST, error: "Conflict", current: "@a1 5f\nWords" }));

  expect(result.content).toStrictEqual([{ type: "text", text: `${REQUEST.message}\n\ncurrent:\n@a1 5f\nWords` }]);
});

test("[PKG-3] a JSON-RPC error carries the code of its name and reads back as the same failure", () => {
  fc.assert(
    fc.property(inputs, (input) => {
      const error = toJsonRpcError(failure(input));
      const { error: _name, ...data } = failure(input);

      expect(error).toStrictEqual({ code: rowOf(input.error).code, message: input.message, data });
      expect(fromJsonRpcError(structuredClone(error))).toStrictEqual(failure(input));
    }),
  );
});

test("[PKG-3] an error that is not one of this protocol's is not a failure", () => {
  const data = { ...REQUEST, retryable: false };

  expect(fromJsonRpcError({ code: METHOD_NOT_FOUND, message: "Method not found" })).toBeUndefined();
  expect(fromJsonRpcError({ code: METHOD_NOT_FOUND, message: "Method not found", data })).toBeUndefined();
  expect(fromJsonRpcError({ code: -32_050, message: "Not found", data: { message: 1 } })).toBeUndefined();
  expect(fromJsonRpcError("Not found")).toBeUndefined();
});

test.each(ERROR_NAMES)("[PKG-3] a %s failure must carry retryAfterMs exactly when the table says it carries it", (error) => {
  const { retryAfterMs: _carried, ...bare } = { retryAfterMs: 0, ...failure(inputOf(error)) };

  expect(verdict(FailureSchema, { ...bare, retryAfterMs: 1500 })).toBe(true);
  expect(verdict(FailureSchema, bare)).toBe(!rowOf(error).meaning.includes("Carries retryAfterMs"));
  expect(verdict(FailureSchema, { ...bare, error: "Unknown" })).toBe(false);
});

test("[VER-1] a failure reads back without the fields the spec does not know", () => {
  fc.assert(
    fc.property(inputs, (input) => {
      const result = validate(FailureSchema, { ...failure(input), extra: 1 });

      expect(result).toStrictEqual({ ok: true, value: failure(input) });
    }),
  );
});
