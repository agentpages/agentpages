import { type Answer, DocChangeSchema, MAX_LIMIT, TypeInfoSchema, validate } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { comment, REPLY, THREAD, withThread } from "./support/comments.ts";
import { docEdit, documentWorld, DOC_TYPE, NEW_DOCUMENT, writing } from "./support/documents.ts";
import { PICTURE, rendererOf } from "./support/renderer.ts";
import { call, failureOf, HTML, inTurn, op, PAGE, publishing, sharedPage, world } from "./support/store.ts";

/** A call of a tool that the Store refuses, and what it says of it. */
type Told = [tool: string, input: Record<string, unknown>, message: string];

const toldOf = (answer: Answer): unknown => failureOf(answer)?.message;

const AT_MOST = { title: "text of 1 to 255 characters", description: "text of at most 1024 characters", text: "text of at most 65536 characters" };

const FIELDS: Told[] = [
  ["pages_publish", { title: "" }, `title: must be ${AT_MOST.title}, not the text "".`],
  ["pages_publish", { description: 7 }, `description: must be ${AT_MOST.description}, not 7.`],
  ["types_publish", { guides: { a: 7 } }, `guides.a: must be ${AT_MOST.text}, not 7.`],
  ["pages_get", { version: -1 }, "version: must be a whole number from 0, not -1."],
  ["pages_list", { limit: 0 }, `limit: must be a whole number from 1 to ${String(MAX_LIMIT)}, not 0.`],
  ["pages_list", { cursor: 7 }, "cursor: must be the nextCursor of the last result of this tool, as it was, not 7."],
  ["state_commit", { ops: [{ op: "merge", collection: "a", id: "a", update: 7 }] }, "ops[0].update: must be base64 in the standard alphabet, with padding, not 7."],
  ["comments_reply", { threadId: 7 }, "threadId: must be the id of a thread, as comments_list returns it: 1 to 128 letters, digits, _ or -, not 7."],
  ["comments_react", { entryId: 7 }, "entryId: must be the id of an entry of the thread, as comments_list returns it: 1 to 128 letters, digits, _ or -, not 7."],
  ["comments_reply", { body: " \n" }, String.raw`body: must be your reply: text of 1 to 65536 characters, not the text " \n".`],
  ["types_get", { typeId: 7 }, "typeId: must be the typeId of a type, as types_list returns it: 1 to 128 letters, digits, _ or -, not 7."],
  ["pages_get", { pageId: 7 }, "pageId: must be a UUID in lowercase: the pageId of a page as pages_list returns it, not 7."],
  ["files_get", { id: 7 }, "id: must be the id of a file, not its name, as files_list returns it: 1 to 128 letters, digits, _ or -, not 7."],
  ["files_put", { mimeType: 7 }, 'mimeType: must be a MIME type, such as "image/png", not 7.'],
  ["files_put", { blob: "" }, 'blob: must be the bytes of the file as base64 in the standard alphabet, with padding: at least one byte, not the text "".'],
  ["types_guide", { topics: [] }, "topics: must be a list of at least one topic of the type, as types_list gives them, not an empty list."],
];

test.each(FIELDS)("[ERR-3] %s with %j says what that field must be", async (...[tool, input, message]) => {
  const told = String(toldOf(await call(world(), [tool, input])));

  expect(told.split("\n- ")).toContain(message);
});

const errorsOf = (answers: Answer[]): unknown[] => answers.map((answer) => failureOf(answer)?.error);

test("[COMMON-7] a reply has a letter that is no space, and at most 65536 characters", async () => {
  const { target } = await withThread();
  const bodies = [" \n", "", "a".repeat(65_537), ` \n${"a".repeat(65_534)}`];
  const answers = await inTurn(bodies, (body) => call(target, ["comments_reply", { opId: op(bodies.indexOf(body) + 10), pageId: PAGE, threadId: THREAD, body }]));

  expect(errorsOf(answers)).toStrictEqual(["InvalidParams", "InvalidParams", "InvalidParams", undefined]);
});

const putOf = (mimeType: string, n: number): [string, unknown] => ["files_put", { opId: op(n), pageId: PAGE, id: `f${String(n)}`, name: "a", mimeType, blob: "AQI=" }];

test("[COMMON-7] a mimeType that an agent sends is a type and a subtype, with any parameters, of at most 255 characters", async () => {
  const { target } = await sharedPage();
  const wrong = ["text", "text/", " text/plain", "text/plain x", "text/plain; a\nb", `text/${"a".repeat(251)}`];
  const right = ["text/plain; charset=utf-8", `text/${"a".repeat(250)}`];
  const answers = await inTurn([...wrong, ...right], (type) => call(target, putOf(type, [...wrong, ...right].indexOf(type) + 10)));

  expect(errorsOf(answers)).toStrictEqual([...wrong.map(() => "InvalidParams"), undefined, undefined]);
});

test("[ERR-3] a name that is not there is told with those that are like it", async () => {
  const { target } = await sharedPage();
  await inTurn([["types_publish", { opId: op(10), baseVersion: 0, ...DOC_TYPE, typeId: "report", collections: {} }], putOf("text/plain", 21)] satisfies [string, unknown][], (made) => call(target, made));
  const answers = await inTurn([["types_get", { typeId: "reprot" }], ["files_get", { pageId: PAGE, id: "f2" }]] satisfies [string, unknown][], (asked) => call(target, asked));

  expect(answers.map(toldOf)).toStrictEqual(["There is no type reprot. Did you mean report?", "The page has no file f2. Did you mean f21?"]);
});

test("[ERR-3] a version that is not there is told with those that are", async () => {
  const { target } = await sharedPage();
  const type = { ...DOC_TYPE, typeId: "report", collections: {} };
  await call(target, ["types_publish", { opId: op(10), baseVersion: 0, ...type }]);
  const first = await call(target, ["types_get", { typeId: "report", version: 2 }]);
  await call(target, ["types_publish", { opId: op(11), baseVersion: 1, ...type }]);
  const second = await call(target, ["types_get", { typeId: "report", version: 3 }]);

  expect([first, second].map(toldOf)).toStrictEqual([
    "The type report has no version 2. It has only version 1. Without a version you get the newest.",
    "The type report has no version 3. It has 1 to 2. Without a version you get the newest.",
  ]);
});

test("[ERR-3] [ERR-4] a thread that is not there is told with the newest there are, and how each starts", async () => {
  const { target, url } = await withThread();
  const missing: [string, unknown] = ["comments_resolve", { opId: op(20), pageId: PAGE, threadId: "gone" }];
  const none = await call((await sharedPage()).target, missing);
  target.driver.advance(1000);
  await comment(target, { operation: "comments_start", subject: "bob", input: { opId: op(12), url, body: "Later" } });
  await call(target, REPLY);
  const answer = await call(target, missing);

  expect(failureOf(none)).toMatchObject({ error: "NotFound", message: "The page has no thread gone. There are none." });
  expect(failureOf(none)).not.toHaveProperty("current");
  expect(failureOf(answer)).toMatchObject({
    error: "NotFound",
    message: `The page has no thread gone. There are: ${op(12)}, ${THREAD}.`,
    current: `${op(12)} open "Later"\n${THREAD} open "First"`,
  });
});

test("[ERR-3] a caller without access is told who has it", async () => {
  const { target, url } = await sharedPage();
  await call(target, ["pages_set_access", { opId: op(10), pageId: PAGE, access: "link-read" }]);
  const agent = await target.driver.call({ tool: "pages_get", input: { pageId: PAGE }, subject: "bob" });
  const viewer = await comment(target, { operation: "comments_start", subject: "bob", input: { opId: op(12), url, body: "No" } });

  expect([agent, viewer].map(toldOf)).toStrictEqual([
    "The page is another person's, and only its owner may use it. pages_list has your pages.",
    "The caller has no write access to the page.",
  ]);
});

test("[PROSE-14] two ops that are refused are told together, with what the blocks of one hold now", async () => {
  const target = documentWorld();
  await call(target, ["types_publish", { opId: op(10), baseVersion: 0, ...DOC_TYPE }]);
  await call(target, NEW_DOCUMENT);
  const written = JSON.stringify(await call(target, writing(2, "One\n\nTwo\n\nThree")));
  const [one, , three] = Array.from(written.matchAll(/@(\w+)/gu), ([, id]) => String(id));
  const answer = await call(target, docEdit(3, { op: "replace", target: { blocks: [one, three] }, content: { text: "x" }, force: true }, { op: "delete", target: { blocks: [one] } }));

  expect(failureOf(answer)).toMatchObject({
    code: "blocks_apart",
    opIndex: 0,
    message: expect.stringMatching(/^Nothing was done\. Put these 2 right and call again:\n- ops\[0\]: These blocks do not follow each other\. .*\n- ops\[1\]: This takes whole blocks away/u) as unknown,
    current: expect.stringMatching(/^@\w+ \w+\nOne$/u) as unknown,
  });
});

test("[ERR-3] an opId that is not a UUID is told what one is, with a fresh example", async () => {
  const told = String(toldOf(await call(world(), ["pages_delete", { opId: "bad" }])));

  expect(told).toMatch(/opId: must be a UUID in lowercase, a new one for each change, such as [0-9a-f-]{36}, not the text "bad"\./u);
});

test("[TYPES-5] [TYPES-14] a type with a bad collection schema or a stale baseVersion is told why", async () => {
  const target = world();
  const base = { ...DOC_TYPE, typeId: "report", collections: {} };
  const badSchema = await call(target, ["types_publish", { ...base, opId: op(10), baseVersion: 0, collections: { tasks: { schema: { notAKeyword: true } } } }]);
  const firstStale = await call(target, ["types_publish", { ...base, opId: op(11), baseVersion: 1 }]);
  await call(target, ["types_publish", { ...base, opId: op(12), baseVersion: 0 }]);
  const nextStale = await call(target, ["types_publish", { ...base, opId: op(13), baseVersion: 0 }]);

  expect([badSchema, firstStale, nextStale].map(toldOf)).toStrictEqual([
    'collections.tasks.schema: "notAKeyword" is no keyword of JSON Schema 2020-12. Leave it out, or say it in a description.',
    "There is no type report yet, so its baseVersion must be 0.",
    "The type report is at version 1, and you sent baseVersion: 0. Read it with types_get, make your change in what it has now, then send baseVersion: 1. For another type choose another typeId.",
  ]);
});

const DOC_FIELDS: Told[] = [
  ["doc_read", { view: { kind: "search", text: "" } }, 'view.text: must be words of the document, as they are there, not the text "".'],
  ["doc_read", { view: { kind: "block", id: 7 } }, 'view.id: must be the id of a block, such as "k3f9a", not 7.'],
  ["doc_edit", { ops: [{ op: "delete", target: { find: "a", nth: 0 } }] }, "ops[0].target.nth: must be a whole number from 1, not 0."],
  ["doc_edit", { ops: [{ op: "delete", target: { blocks: [] } }] }, 'ops[0].target.blocks: must be a list of at least one id of a block, such as ["k3f9a"], not an empty list.'],
  ["doc_edit", { ops: [{ op: "insert", at: { root: true }, side: "end", content: { text: "" } }] }, 'ops[0].content.text: must be text with at least one letter, not the text "".'],
];

test.each(DOC_FIELDS)("[ERR-3] %s with %j says what that field must be", async (...[tool, input, message]) => {
  const told = String(toldOf(await call(documentWorld(), [tool, input])));

  expect(told.split("\n- ")).toContain(message);
});

test("[ERR-3] pages_render with a zero viewport side says what a side must be", async () => {
  const target = world({ ports: { renderer: rendererOf(PICTURE).renderer } });
  const told = String(toldOf(await call(target, ["pages_render", { pageId: PAGE, viewport: { width: 0, height: 1 } }])));

  expect(told).toBe("viewport.width: must be a whole number from 1, not 0.");
});

test("[PKG-2] DocChangeSchema names the union shapes of targets and content", () => {
  const names = { tabs: [], enums: [], people: [], me: "" };
  const invalid = [
    [{ op: "delete", target: 7 }],
    [{ op: "insert", at: { root: true }, side: "end", content: 7 }],
    [{ op: "replace", target: { root: true }, content: 7 }],
  ];

  expect(invalid.map((ops) => validate(DocChangeSchema, { ops, names }))).toMatchObject([
    { ok: false, issues: [{ message: "Expected { find, nth?, all?, within? }, { blocks, row?, col? } or { root: true }" }] },
    { ok: false, issues: [{ message: "Expected { markdown } or { text }" }] },
    { ok: false, issues: [{ message: "Expected { markdown } or { text }" }] },
  ]);
});

test("[PKG-2] DocChangeSchema names the shapes of an anchor of a thread", () => {
  const names = { tabs: [], enums: [], people: [], me: "" };

  expect(validate(DocChangeSchema, { thread: "t1", anchor: 7, names })).toMatchObject({
    ok: false,
    issues: [{ message: "Expected { find, nth?, within? }, { blocks, row?, col? } of one block or cell, or { chars }" }],
  });
});

test.each(["a change", null, 7])("[PKG-2] DocChangeSchema tells that %j is neither ops nor a thread", (input) => {
  expect(validate(DocChangeSchema, input)).toMatchObject({ ok: false });
});

test("[PAGES-1] [PAGES-7] pages_publish tells why a missing type version, a kind change, or a stale baseVersion was refused", async () => {
  const target = world();
  await call(target, ["types_publish", { ...DOC_TYPE, typeId: "report", collections: {}, opId: op(10), baseVersion: 0 }]);
  const missingTypeVersion = await call(target, ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 11 }), content: { kind: "type", typeId: "report", typeVersion: 2 } }]);
  const staleMissing = await call(target, ["pages_publish", publishing({ page: 1, baseVersion: 1, op: 12 })]);
  await call(target, ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 13 }), title: "Plan" }]);
  const staleZero = await call(target, ["pages_publish", publishing({ page: 1, baseVersion: 0, op: 14 })]);
  const staleVersion = await call(target, ["pages_publish", publishing({ page: 1, baseVersion: 2, op: 15 })]);
  const htmlToType = await call(target, ["pages_publish", { ...publishing({ page: 1, baseVersion: 1, op: 16 }), content: { kind: "type", typeId: "report" } }]);
  await call(target, ["pages_publish", { ...publishing({ page: 2, baseVersion: 0, op: 17 }), content: { kind: "type", typeId: "report" } }]);
  const typeToHtml = await call(target, ["pages_publish", { ...publishing({ page: 2, baseVersion: 1, op: 18 }), content: { kind: "html", html: HTML } }]);

  expect([missingTypeVersion, staleMissing, staleVersion, htmlToType, typeToHtml].map(toldOf)).toStrictEqual([
    "The type report has no version 2. It has only version 1. Without a version you get the newest.",
    `There is no page ${PAGE} yet, so its baseVersion must be 0. To change a page you have, send its pageId. You have no pages: pages_publish makes one.`,
    "The page is at version 1, and your content was made from version 2. Read it with pages_get, make your change in what it has now, then send baseVersion: 1.",
    'This page is HTML and stays so: send content { "kind": "html", "html": "…" }, or choose a new pageId for a page of a type.',
    "This page is of the type report and stays so. doc_edit or state_commit change what it holds. To make a page of something else, choose a new pageId.",
  ]);
  expect(String(toldOf(staleZero))).toMatch(new RegExp(`^You have a page ${PAGE} already: "Plan", at version 1\\. For a new page choose a new pageId, such as [0-9a-f-]{36}\\. To change this one, read it with pages_get and make your change in what it has\\.$`, "u"));
});

test("[PKG-2] a map with a name or a value that does not fit is one issue, at the map", () => {
  const type = { typeId: "a", title: "A", description: "", collections: {}, exports: {}, topics: [], version: 1, updatedAt: "2026-01-01T00:00:00.000Z" };
  const issues = [{ message: "Expected an object in which every name and value fits", path: ["collections"] }];

  expect(validate(TypeInfoSchema, { ...type, collections: { "no id": { live: "prose" }, a: 7 } })).toStrictEqual({ ok: false, issues });
});
