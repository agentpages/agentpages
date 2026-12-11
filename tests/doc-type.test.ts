import { docType } from "@agentpages/doc";
import { MODEL, proseModel } from "@agentpages/prose";
import { expect, test } from "vitest";
import { ADVERTISED, call, errorOf, HTML, inTurn, op, publishing, world } from "./support/store.ts";

const PUBLISHING: [string, unknown][] = [
  ["types_publish", { ...docType(HTML), opId: op(8), baseVersion: 0 }],
  ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 1 }), content: { kind: "type", typeId: "doc", typeVersion: 1 } }],
];

test("[TYPES-1] [TYPES-9] a Store that has the model takes the type, and a page of it", async () => {
  const capability = { ...ADVERTISED, ...(ADVERTISED.state && { state: { ...ADVERTISED.state, models: [MODEL] } }) };
  const target = world({ ports: { models: new Map([[MODEL, proseModel]]) }, config: { capability } });
  const errors = await inTurn(PUBLISHING, async (request) => errorOf(await call(target, request)));

  expect(errors).toStrictEqual([undefined, undefined]);
});
