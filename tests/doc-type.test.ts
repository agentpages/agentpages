import { type Block, blocksOf, docOf, docType, schema, settle } from "@agentpages/doc";
import { TOOL_SCHEMAS } from "@agentpages/protocol";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import { freshIds, paragraph } from "./support/doc.ts";
import { isObject } from "./support/json.ts";
import { examplesIn, RECIPES, recipeBetween } from "./support/recipes.ts";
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

const list = async (target: World): Promise<Block[]> => {
  const listed = await call(target, ["state_list", { pageId: PAGE, scope: "page", collection: "blocks" }]);
  return blocksOf(docOf(resultOf(TOOL_SCHEMAS.state_list.result, listed).documents));
};

test("[TYPES-1] [TYPES-9] a Store takes the type, and the commit its instructions show, which the editor shows in that order", async () => {
  const target = await docPage();
  const done = await call(target, ["state_commit", { ...example(), pageId: PAGE, opId: op(2) }]);

  expect([errorOf(done), (await list(target)).map(({ id, data }) => [id, data.parent, data.kind])]).toStrictEqual([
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

/** The error of a commit that puts these blocks. */
const putting = async (target: World, [opNumber, blocks]: [number, Block[]]): Promise<string | undefined> =>
  errorOf(await call(target, ["state_commit", { pageId: PAGE, scope: "page", opId: op(opNumber), ops: blocks.map((block) => ({ op: "put", collection: "blocks", ...block })) }]));

/** Three blocks that a person wrote in the editor, one after the other. */
const written = (random: () => number): Block[] => {
  const ids = freshIds();
  return blocksOf(
    [0, 1, 2].reduce((doc) => {
      const edit = new Transform(doc).insert(doc.content.size, schema.node("paragraph"));
      settle(edit, { before: doc, ids, random });
      return edit.doc;
    }, docOf([])),
  );
};

test("[TREE-3] the indexes that the instructions tell an agent to choose put blocks where it wants them in what a person wrote", async () => {
  const target = await docPage();
  const people = written(Math.random);
  const [first = "", second = "", third = "", last = ""] = people.map(({ data }) => data.index);
  const between = recipeBetween(first, second);
  const closer = recipeBetween(first, between);
  const errors = [
    await putting(target, [2, people]),
    await putting(target, [
      3,
      [
        ["before", recipeBetween("", first)],
        ["closest", recipeBetween(first, closer)],
        ["closer", closer],
        ["between", between],
        ["later", recipeBetween(second, third)],
        ["several-1", `${last}a1`],
        ["several-2", `${last}a2`],
      ].map(([id = "", index = ""]) => paragraph(id, [null, index])),
    ]),
    await putting(target, [4, [paragraph("appended", [null, `${last}a2V`])]]),
  ];
  const [one, two, three, four] = people.map(({ id }) => id);

  expect(errors).toStrictEqual([undefined, undefined, undefined]);
  expect((await list(target)).map(({ id }) => id)).toStrictEqual([
    "before", one, "closest", "closer", "between", two, "later", three, four, "several-1", "several-2", "appended",
  ]);
});

test("[TREE-3] the instructions say how to choose an index, with examples that do as they say", () => {
  const { instructions } = docType(HTML);
  const { said, made } = examplesIn(instructions);

  expect(RECIPES.filter((recipe) => !recipe.test(instructions))).toStrictEqual([]);
  expect([said, made]).toStrictEqual([["a1V", "a10V", "a100V"], ["a1V", "a10V", "a100V"]]);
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
