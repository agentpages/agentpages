import { PROSE } from "@agentpages/protocol";
import { docType } from "@agentpages/doc";
import { proseModel } from "@agentpages/prose";
import { expect, test } from "vitest";
import { ADVERTISED, call, errorOf, HTML, inTurn, op, publishing, world } from "./support/store.ts";

const PUBLISHING: [string, unknown][] = [
  ["types_publish", { ...docType(HTML), opId: op(8), baseVersion: 0 }],
  ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 1 }), content: { kind: "type", typeId: "doc", typeVersion: 1 } }],
];

const { state } = ADVERTISED;

const CAPABILITY = { ...ADVERTISED, ...(state && { state: { ...state, models: [PROSE] } }) };

test("[TYPES-1] [TYPES-9] a Store that has the model takes the type, and a page of it", async () => {
  const target = world({ ports: { models: new Map([[PROSE, proseModel]]) }, config: { capability: CAPABILITY } });
  const errors = await inTurn(PUBLISHING, async (request) => errorOf(await call(target, request)));

  expect(errors).toStrictEqual([undefined, undefined]);
});

test("[TYPES-1] the type says what a document is for, and which tools an agent writes and reads it with", () => {
  expect(docType(HTML)).toMatchObject({
    description: expect.stringContaining("write together") as unknown,
    instructions: expect.stringMatching(/`doc_edit`.*`doc_read`/u) as unknown,
  });
});
