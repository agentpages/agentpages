import { expect, test } from "vitest";
import { docTypeOf } from "./support/doc-type.ts";
import { documentWorld } from "./support/documents.ts";
import { call, errorOf, HTML, inTurn, op, publishing } from "./support/store.ts";

const PUBLISHING: [string, unknown][] = [
  ["types_publish", { ...docTypeOf(HTML), opId: op(8), baseVersion: 0 }],
  ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 1 }), content: { kind: "type", typeId: "doc", typeVersion: 1 } }],
];

test("[TYPES-1] [TYPES-9] a Store that has the model takes the type, and a page of it", async () => {
  const target = documentWorld();
  const errors = await inTurn(PUBLISHING, async (request) => errorOf(await call(target, request)));

  expect(errors).toStrictEqual([undefined, undefined]);
});

test("[TYPES-1] the type says what a document is for, and teaches an agent to write one and to answer its comments", () => {
  const { description, guides } = docTypeOf(HTML);

  expect(description).toContain("write together");
  expect(Object.keys(guides)).toStrictEqual(["chips", "comments", "editing", "styling", "tables", "tabs", "visuals"]);
  expect(guides.comments).toContain("Comments and suggestions");
});
