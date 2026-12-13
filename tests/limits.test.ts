import {
  base64Size,
  commitLimitProblem,
  commitProblem,
  fileProblem,
  htmlProblem,
  type Limits,
  type Op,
  schemaProblem,
  viewportProblem,
} from "@agentpages/protocol";
import * as fc from "fast-check";
import { expect, test } from "vitest";

const LIMITS: Limits = {
  requestTimeoutMs: 1,
  maxWaitMs: 1,
  syncIntervalMs: 1,
  exportTimeoutMs: 1,
  maxHtmlBytes: 1,
  maxSchemaBytes: 1,
  opRetentionSeconds: 1,
  commitRetentionSeconds: 1,
  maxThreadEntries: 1,
  maxRequestBytes: 1,
};

const texts = fc.string({ unit: fc.constantFrom("a", "é", "\u{1F600}", '"'), maxLength: 6 });

interface Place {
  collection: string;
  id: string;
}

const places: fc.Arbitrary<Place> = fc.record({ collection: fc.constantFrom("a", "b"), id: fc.constantFrom("x", "y", "z") });

const deleteAt = (place: Place): Op => ({ op: "delete", ...place });

const putAt = ([place, text]: [Place, string]): Op => ({ op: "put", ...place, data: { text } });

const mergeAt = ([place, bytes]: [Place, Uint8Array]): Op => ({ op: "merge", ...place, update: Buffer.from(bytes).toString("base64") });

const updates = fc.uint8Array({ maxLength: 12 });

const ops: fc.Arbitrary<Op[]> = fc.array(fc.oneof(places.map(deleteAt), fc.tuple(places, texts).map(putAt), fc.tuple(places, updates).map(mergeAt)), {
  maxLength: 5,
});

const keyOf = (op: Op): string => JSON.stringify([op.collection, op.id]);

const isTooLarge = (op: Op, limits: StateLimits): boolean => {
  if (op.op === "merge") return Buffer.from(op.update, "base64").length > limits.maxUpdateBytes;
  return op.op === "put" && Buffer.byteLength(JSON.stringify(op.data)) > limits.maxDocumentBytes;
};

/** The places of the ops on a document that an earlier op is on. */
const repeatsIn = (commit: Op[]): number[] => [...commit.keys()].filter((at) => commit.findIndex((op) => keyOf(op) === commit.slice(at, at + 1).map(keyOf)[0]) < at);

const about = (text: string): unknown => expect.stringContaining(text);

const saying = (pattern: RegExp): unknown => expect.stringMatching(pattern);

interface StateLimits {
  maxOpsPerCommit: number;
  maxDocumentBytes: number;
  maxUpdateBytes: number;
}

/** What section 4.1 says makes a commit malformed, read independently of the package. */
const expectedProblem = (commit: Op[], limits: StateLimits): unknown => {
  const tooMany = commit.length > limits.maxOpsPerCommit ? [`ops: there are ${commit.length}, and a commit may have at most ${limits.maxOpsPerCommit}. `] : [];
  const repeats = repeatsIn(commit);
  const named = [...tooMany, ...repeats.map((at) => `ops[${at}]: it is of `)];
  if (named.length === 0) return undefined;
  return { error: "InvalidParams", message: saying(new RegExp(named.map((text) => text.replaceAll(/[[\].]/gu, "\\$&")).join("[\\s\\S]+"), "u")), ...(repeats.length > 0 && { opIndex: repeats[0] }) };
};

/** What section 4.1 says of a commit whose data is too large. */
const expectedLimitProblem = (commit: Op[], limits: StateLimits): unknown => {
  const opIndex = commit.findIndex((op) => isTooLarge(op, limits));
  return opIndex === -1 ? undefined : { error: "LimitExceeded", message: about(`ops[${opIndex}].`), opIndex };
};

interface Sizes {
  width: number;
  height: number;
  maxWidth: number;
  maxHeight: number;
}

const fits = ({ width, height, maxWidth, maxHeight }: Sizes): boolean => width <= maxWidth && height <= maxHeight;

test("[STATE-14] a commit is malformed when it has too many ops or two on one document, and too large apart from that", () => {
  const limits = fc.record({ maxOpsPerCommit: fc.nat(6), maxDocumentBytes: fc.integer({ min: 9, max: 30 }), maxUpdateBytes: fc.nat(12) });

  fc.assert(
    fc.property(ops, limits, (commit, chosen) => {
      const check = { ops: commit, limits: { ...chosen, liveChanges: true, maxLiveBytes: 4096, models: [] } };

      expect(commitProblem(check)).toStrictEqual(expectedProblem(commit, chosen));
      expect(commitLimitProblem(check)).toStrictEqual(expectedLimitProblem(commit, chosen));
    }),
    { numRuns: 500 },
  );
});

test("[ERR-3] a commit's problem names the limit it broke", () => {
  const big: Op = { op: "put", collection: "a", id: "x", data: { text: "four" } };
  const limits = { maxOpsPerCommit: 1, maxDocumentBytes: 14, liveChanges: false, maxUpdateBytes: 256, maxLiveBytes: 4096, models: [] };

  expect(commitProblem({ ops: [big, big], limits })?.message).toContain("ops: there are 2, and a commit may have at most 1. Send the rest in another.");
  expect(commitProblem({ ops: [big, big], limits })?.message).toContain("ops[1]: it is of a/x, as ops[0] is, and a commit has one op for a document. Make them one.");
  expect(commitLimitProblem({ ops: [big], limits })?.message).toContain("ops[0].data: it has 15 bytes as JSON, and a document may have at most 14. ");
  expect(commitLimitProblem({ ops: [big], limits: { ...limits, maxDocumentBytes: 15 } })).toBeUndefined();
  expect(commitLimitProblem({ ops: [{ op: "merge", collection: "a", id: "x", update: "AAAA" }], limits: { ...limits, maxUpdateBytes: 2 } })?.message).toContain("ops[0].update: it has 3 bytes, and an update may have at most 2. ");
});

test("[FILES-5] the size of a file is the decoded length of its blob", () => {
  fc.assert(
    fc.property(fc.uint8Array({ maxLength: 40 }), fc.nat(40), (bytes, maxFileBytes) => {
      const blob = Buffer.from(bytes).toString("base64");
      const problem = fileProblem({ blob, limits: { maxFileBytes } });

      expect(base64Size(blob)).toBe(bytes.length);
      expect(problem === undefined).toBe(bytes.length <= maxFileBytes);
    }),
  );
});

test("[FILES-7] a file larger than the Store's limit exceeds it", () => {
  const problem = fileProblem({ blob: "AAAAAA==", limits: { maxFileBytes: 3 } });

  expect(problem).toStrictEqual({ error: "LimitExceeded", message: about("4 bytes") });
  expect(problem?.message).toContain("at most 3. Send a smaller one");
  expect(fileProblem({ blob: "AAAAAA==", limits: { maxFileBytes: 4 } })).toBeUndefined();
});

test("[PAGES-17] html larger than the Store's limit, in UTF-8 bytes, exceeds it", () => {
  fc.assert(
    fc.property(texts, fc.nat(24), (html, maxHtmlBytes) => {
      const problem = htmlProblem({ html, limits: { ...LIMITS, maxHtmlBytes } });

      expect(problem === undefined).toBe(Buffer.byteLength(html) <= maxHtmlBytes);
    }),
  );

  const problem = htmlProblem({ html: "éé", limits: { ...LIMITS, maxHtmlBytes: 3 } });

  expect(problem).toStrictEqual({ error: "LimitExceeded", message: about("4 bytes") });
  expect(problem?.message).toContain("at most 3. Make it smaller");
  expect(htmlProblem({ html: "éé", limits: { ...LIMITS, maxHtmlBytes: 4 } })).toBeUndefined();
});

test("[TYPES-15] a schema larger than the Store's limit, as UTF-8 JSON without whitespace, exceeds it", () => {
  fc.assert(
    fc.property(texts, fc.nat(40), (title, maxSchemaBytes) => {
      const schema = { title, type: "object" };
      const problem = schemaProblem({ schema, limits: { ...LIMITS, maxSchemaBytes } });

      expect(problem === undefined).toBe(Buffer.byteLength(JSON.stringify(schema)) <= maxSchemaBytes);
    }),
  );

  const problem = schemaProblem({ schema: { title: "é" }, limits: { ...LIMITS, maxSchemaBytes: 13 } });

  expect(problem).toStrictEqual({ error: "LimitExceeded", message: about("14 bytes") });
  expect(problem?.message).toContain("at most 13. Make it smaller");
  expect(schemaProblem({ schema: { title: "é" }, limits: { ...LIMITS, maxSchemaBytes: 14 } })).toBeUndefined();
});

test("[PKG-4] a viewport wider or taller than the Store's limit exceeds it", () => {
  const sizes = fc.record({ width: fc.nat(4), height: fc.nat(4), maxWidth: fc.nat(4), maxHeight: fc.nat(4) });

  fc.assert(
    fc.property(sizes, (chosen) => {
      const limits = { ...chosen, settleTimeoutMs: 1 };
      const problem = viewportProblem({ viewport: chosen, limits });

      expect(problem === undefined).toBe(fits(chosen));
    }),
  );
});

test("[ERR-3] a viewport's problem names both sizes", () => {
  const limits = { maxWidth: 1920, maxHeight: 1080, settleTimeoutMs: 1 };

  expect(viewportProblem({ viewport: { width: 1921, height: 600 }, limits })).toStrictEqual({
    error: "LimitExceeded",
    message: expect.stringMatching(/1921 by 600.*1920 by 1080/u) as unknown,
  });
});
