import { blocksOf, docOf, docType } from "@agentpages/doc";
import { TOOL_SCHEMAS } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { isObject } from "./support/json.ts";
import { ADVERTISED, call, errorOf, HTML, inTurn, op, PAGE, publishing, resultOf, world, type World } from "./support/store.ts";

const ROOMY = { ...ADVERTISED, limits: { ...ADVERTISED.limits, maxSchemaBytes: 65_536 } };

const CONTENT = { kind: "type", typeId: "doc", typeVersion: 1 };

const PUBLISHING: [string, unknown][] = [
  ["types_publish", { ...docType(HTML), opId: op(8), baseVersion: 0 }],
  ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 1 }), content: CONTENT }],
];

/** A Store with `PAGE` as a page of the type `doc`. */
const docPage = async (): Promise<World> => {
  const target = world({ config: { capability: ROOMY } });
  const errors = await inTurn(PUBLISHING, async (request) => errorOf(await call(target, request)));

  expect(errors).toStrictEqual([undefined, undefined]);

  return target;
};

/** The commit that the instructions of the type show to an agent. */
const example = (): Record<string, unknown> => {
  const parsed: unknown = JSON.parse(/```json\n(?<json>[\s\S]+?)```/u.exec(docType(HTML).instructions)?.groups?.json ?? "");
  return isObject(parsed) ? parsed : {};
};

const outlineOf = async (target: World): Promise<unknown> => {
  const listed = await call(target, ["state_list", { pageId: PAGE, scope: "page", collection: "blocks" }]);
  const { documents } = resultOf(TOOL_SCHEMAS.state_list.result, listed);
  return blocksOf(docOf(documents)).map(({ id, data }) => [id, data.parent, data.kind]);
};

test("[TYPES-1] [TYPES-9] a Store takes the type, and the commit its instructions show, which the editor shows in that order", async () => {
  const target = await docPage();
  const done = await call(target, ["state_commit", { ...example(), pageId: PAGE, opId: op(2) }]);

  expect([errorOf(done), await outlineOf(target)]).toStrictEqual([
    undefined,
    [
      ["title", null, "heading"],
      ["intro", null, "paragraph"],
      ["first", null, "list-item"],
      ["first-a", "first", "list-item"],
      ["second", null, "list-item"],
    ],
  ]);
});

test("the type has a title, says what it is for, shows the given html and exports nothing", () => {
  const { description, ...type } = docType(HTML);

  expect(type).toMatchObject({ typeId: "doc", title: "Document", exports: {}, content: { html: HTML } });
  expect(description).toContain("headings");
});

const TEXT = [{ text: "a" }];

/** The error of a commit that puts one block at the top of a document. */
const errorFor = async (data: object): Promise<string | undefined> =>
  errorOf(await call(await docPage(), ["state_commit", { pageId: PAGE, scope: "page", opId: op(3), ops: [{ op: "put", collection: "blocks", id: "a", data: { parent: null, index: "a", ...data } }] }]));

const span = (fields: object): object => ({ kind: "paragraph", content: [{ text: "a", ...fields }] });

const ACCEPTED: object[] = [
  { kind: "paragraph", content: [] },
  { kind: "quote", content: TEXT },
  { kind: "heading", level: 3, content: TEXT },
  { kind: "list-item", list: "ordered", content: TEXT },
  { kind: "code", text: "" },
  { kind: "divider" },
  span({ bold: true, italic: true, code: true, link: "mailto:a@a.test" }),
  span({ link: "http://a.test" }),
];

test.each(ACCEPTED)("a block is taken when it is %j", async (data) => {
  expect(await errorFor(data)).toBeUndefined();
});

const REFUSED: object[] = [
  {},
  { kind: "image" },
  { kind: "paragraph" },
  { kind: "paragraph", content: "a" },
  { kind: "paragraph", content: ["a"] },
  { kind: "paragraph", content: [{}] },
  { kind: "paragraph", content: [{ bold: true }] },
  { kind: "paragraph", content: [{ text: 1 }] },
  { kind: "paragraph", content: [{ text: "" }] },
  { kind: "paragraph", content: TEXT, level: 1 },
  { kind: "quote" },
  { kind: "heading", content: TEXT },
  { kind: "heading", level: 0, content: TEXT },
  { kind: "heading", level: 4, content: TEXT },
  { kind: "heading", level: 1 },
  { kind: "list-item", content: TEXT },
  { kind: "list-item", list: "square", content: TEXT },
  { kind: "code" },
  { kind: "code", text: 1 },
  { kind: "code", content: TEXT },
  { kind: "divider", content: [] },
  { kind: "divider", parent: 1 },
  { kind: "divider", index: 1 },
  span({ bold: false }),
  span({ italic: 1 }),
  span({ code: "a" }),
  span({ underline: true }),
  span({ link: 1 }),
  span({ link: "javascript:alert(1)" }),
  span({ link: " javascript:alert(1)" }),
  span({ link: "a.test/https://" }),
];

test.each(REFUSED)("[TYPES-9] a block is refused when it is %j", async (data) => {
  expect(await errorFor(data)).toBe("InvalidParams");
});
