import { createBoardDocument } from "@agentpages/board";
import { proseModel } from "@agentpages/prose";
import { BOARD, type BoardReadResult, BODY, PROSE, toBase64, TOOL_SCHEMAS, toolInputSchema } from "@agentpages/protocol";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { boardWorld, drawing, looking, newBoard, noting } from "./support/board-tools.ts";
import { ADVERTISED, BOB, call, callEach, declaring, failureOf, op, PAGE, PUBLISHED, publishing, resultOf, uuid, type World, world } from "./support/store.ts";
import { pageOfType } from "./support/typed-page.ts";

const BOARD_TOOLS = ["board_edit", "board_read"];

const EMPTY = { seq: 0, text: "board 643d5437 0 elements box empty" };

const said = async (target: World, view: object): Promise<BoardReadResult> => resultOf(TOOL_SCHEMAS.board_read.result, await call(target, looking(view)));

/** What changed on a board after a commit: for each element whether it is new, changed or gone, and its id. */
const changedSince = async (target: World, seq: number): Promise<[number, string[]]> => {
  const read = await said(target, { kind: "since", seq });
  return [read.seq, read.text.split("\n").map((line) => line.split(" ").slice(0, 2).join(" "))];
};

test("[BOARD-1] a Store lists both tools exactly when it has the model of boards", async () => {
  const without = world();

  expect(boardWorld().tools.filter((tool) => tool.startsWith("board_"))).toStrictEqual(BOARD_TOOLS);
  expect(without.tools.filter((tool) => tool.startsWith("board_"))).toStrictEqual([]);
  await expect(call(without, looking({ kind: "board" }))).resolves.toMatchObject({ kind: "unknown-method" });
});

test("[BOARD-27] [BOARD-28] an edit is one commit, and a read says what is there with the seq it is of", async () => {
  const target = await newBoard();
  const before = await said(target, { kind: "board" });
  const made = resultOf(TOOL_SCHEMAS.board_edit.result, await call(target, noting(2, { a: "one", b: "two" })));
  const after = await said(target, { kind: "board" });

  expect(before).toStrictEqual(EMPTY);
  expect(made).toMatchObject({ seq: 1, notices: [], findings: { shown: [], more: 0 } });
  expect(after.seq).toBe(1);
  expect(after.text.split("\n").slice(1).join("\n")).toBe(made.text);
});

test("[BOARD-27] [REL-2] an edit that is sent again is made once, and answers the same", async () => {
  const target = await newBoard();
  const [first, again] = [await call(target, noting(2, { a: "one" })), await call(target, noting(2, { a: "one" }))];

  expect(first).toMatchObject({ kind: "result" });
  expect(again).toStrictEqual(first);
  await expect(changedSince(target, 0)).resolves.toStrictEqual([1, ["new @a"]]);
});

test("[ERR-4] a refusal of the model arrives whole, and nothing of the edit is made", async () => {
  const target = await newBoard();
  const answer = await call(target, drawing(2, { op: "insert", elements: [{ id: "a", kind: "sticky" }] }, { op: "insert", elements: [{ id: "b", kind: "pen" }] }));

  expect(failureOf(answer)).toMatchObject({ error: "InvalidParams", code: "attribute_missing", message: "ops[1] insert elements: pen.points is missing. Give steps such as 0,0 4,2.", opIndex: 1 });
  await expect(said(target, { kind: "board" })).resolves.toStrictEqual(EMPTY);
});

const file = (opNumber: number, pageId: string): [string, unknown] => ["files_put", { opId: op(opNumber), pageId, id: `f${opNumber}`, name: "a", mimeType: "image/png", blob: "AA==" }];

const showing = (opNumber: number, id: string): [string, unknown] => drawing(opNumber, { op: "insert", elements: [{ id, kind: "picture", file: id }] });

test("[BOARD-27] a picture shows a file of its page, and of no other", async () => {
  const target = await newBoard();
  await callEach(target, [["pages_publish", { opId: op(5), pageId: op(5), baseVersion: 0, title: "Other", content: { kind: "type", typeId: "deck" } }], file(6, op(5)), file(7, PAGE)]);
  const refused = await call(target, showing(8, "f6"));
  await call(target, showing(9, "f7"));

  expect(failureOf(refused)).toMatchObject({ error: "Conflict", code: "file_none", message: 'ops[0] insert elements: file received "f6". Name a file of this page.' });
  await expect(changedSince(target, 0)).resolves.toStrictEqual([1, ["new @f7"]]);
});

test("[BOARD-28] a read since a commit has what changed after it", async () => {
  const target = await newBoard();
  await callEach(target, [noting(2, { a: "one" }), noting(3, { b: "two" }), noting(4, { c: "three" })]);

  await expect(changedSince(target, 0)).resolves.toStrictEqual([3, ["new @a", "new @b", "new @c"]]);
  await expect(changedSince(target, 1)).resolves.toStrictEqual([3, ["new @b", "new @c"]]);
  await expect(said(target, { kind: "since", seq: 3 })).resolves.toStrictEqual({ seq: 3, text: "" });
  expect(failureOf(await call(target, looking({ kind: "since", seq: 4 })))).toMatchObject({ error: "InvalidParams" });
});

test("[BOARD-28] a read since more commits than a page of the log has counts them all and ignores other collections and documents", async () => {
  const target = boardWorld();
  await callEach(target, pageOfType({ [BOARD]: { live: BOARD }, meta: { schema: { type: "object" } } }));
  const edits = Array.from({ length: 10 }, (_, index) => noting(20 + index, { [`n${index}`]: "x" }));
  const otherCollection = Array.from({ length: 100 }, (_, index): [string, unknown] => [
    "state_commit",
    { opId: op(100 + index), pageId: PAGE, scope: "page", ops: [{ op: "put", collection: "meta", id: "k", data: { index } }] },
  ]);
  const otherDoc: [string, unknown] = ["state_commit", { opId: op(250), pageId: PAGE, scope: "page", ops: [{ op: "put", collection: "meta", id: "main", data: { x: 1 } }] }];
  const otherYjs = new Y.Doc();
  otherYjs.getMap("elements").set("o/kind", "sticky");
  otherYjs.getMap("elements").set("o/place", { order: "V" });
  const otherBoard: [string, unknown] = ["state_commit", { opId: op(251), pageId: PAGE, scope: "page", ops: [{ op: "merge", collection: BOARD, id: "other", update: toBase64(Y.encodeStateAsUpdate(otherYjs)) }] }];
  await callEach(target, [...edits.slice(0, 1), ...otherCollection, otherDoc, otherBoard, ...edits.slice(1)]);

  await expect(changedSince(target, 1)).resolves.toStrictEqual([112, edits.slice(1).map((_, index) => `new @n${index + 1}`)]);
});

const quiet = (opNumber: number): [string, unknown] => drawing(opNumber, { op: "set", target: { where: { fill: "blue" } }, set: { text: "none" } });

test("[BOARD-2] [REL-2] [REL-26] an edit that changes nothing makes no commit, returns the last seq with a notice, and logs no seq even on retry", async () => {
  const target = await newBoard();
  const atZero = resultOf(TOOL_SCHEMAS.board_edit.result, await call(target, quiet(2)));
  const atZeroRetry = resultOf(TOOL_SCHEMAS.board_edit.result, await call(target, quiet(2)));
  await call(target, noting(3, { a: "one" }));
  await call(target, noting(3, { a: "one" }));
  const atOne = resultOf(TOOL_SCHEMAS.board_edit.result, await call(target, quiet(4)));
  const atOneRetry = resultOf(TOOL_SCHEMAS.board_edit.result, await call(target, quiet(4)));
  const logged = target.logs.filter((record) => record.method === "board_edit");

  expect([atZero, atZeroRetry]).toStrictEqual([
    { seq: 0, text: "", notices: ['ops[0] set did nothing: {"fill":"blue"} matches no element.'], findings: { shown: [], more: 0 } },
    { seq: 0, text: "", notices: ['ops[0] set did nothing: {"fill":"blue"} matches no element.'], findings: { shown: [], more: 0 } },
  ]);
  expect([atOne, atOneRetry]).toStrictEqual([
    { seq: 1, text: "", notices: ['ops[0] set did nothing: {"fill":"blue"} matches no element.'], findings: { shown: [], more: 0 } },
    { seq: 1, text: "", notices: ['ops[0] set did nothing: {"fill":"blue"} matches no element.'], findings: { shown: [], more: 0 } },
  ]);
  expect(logged.map(({ seq }) => seq)).toStrictEqual([undefined, undefined, 1, 1, undefined, undefined]);
  expect(logged.map((record) => "seq" in record)).toStrictEqual([false, false, true, true, false, false]);
  await expect(said(target, { kind: "since", seq: 1 })).resolves.toStrictEqual({ seq: 1, text: "" });
});

test("[BOARD-27] [HOST-18] a board edit wakes a held pages_heads request", async () => {
  const target = await newBoard();
  await call(target, ["pages_set_access", { opId: op(9), pageId: PAGE, access: "link-read" }]);
  const page = resultOf(TOOL_SCHEMAS.pages_get.result, await call(target, ["pages_get", { pageId: PAGE }]));
  const waiting = target.host({ operation: "pages_heads", input: { url: page.url, after: { version: 1, seq: 0, comments: 0 }, waitMs: 5000 }, principal: { kind: "anonymous" }, requestId: "h1" });
  await Promise.resolve();
  await call(target, noting(2, { a: "wake" }));
  await expect(waiting).resolves.toMatchObject({ kind: "result", result: { seq: 1 } });
});

test("[BOARD-30] [STATE-20] a read since a commit that the log no longer reaches says so", async () => {
  const target = await newBoard();
  await callEach(target, [noting(2, { a: "one" }), noting(3, { b: "two" })]);
  target.driver.advance((ADVERTISED.limits.commitRetentionSeconds + 1) * 1000);

  expect(failureOf(await call(target, looking({ kind: "since", seq: 0 })))).toMatchObject({ error: "ResyncRequired" });
});

test("[ACCESS-2] an agent who does not own the board may neither read nor change it", async () => {
  const target = await newBoard();
  await call(target, ["pages_set_access", { opId: op(9), pageId: PAGE, access: "link-read" }]);
  const answers = await Promise.all([noting(2, { a: "one" }), looking({ kind: "board" })].map(([tool, input]) => target.call({ tool, input, principal: BOB })));

  expect(answers.map((answer) => failureOf(answer)?.error)).toStrictEqual(["Forbidden", "Forbidden"]);
  await expect(said(target, { kind: "board" })).resolves.toStrictEqual(EMPTY);
});

test("[BOARD-29] a page that is no board says what it is and what to call instead", async () => {
  const target = boardWorld();
  await call(target, PUBLISHED);
  const answers = [await call(target, noting(2, { a: "one" })), await call(target, looking({ kind: "board" }))];
  const message = "pageId: this page is HTML, not a board. Read it with pages_get and change it with pages_publish.";

  expect(answers.map(failureOf)).toMatchObject([{ error: "InvalidParams", message }, { error: "InvalidParams", message }]);

  const both = world({
    ports: { models: new Map([[BOARD, createBoardDocument({ maxElements: 40 }).model], [PROSE, proseModel]]) },
    config: { capability: { ...ADVERTISED, state: { maxDocumentBytes: 1024, maxUpdateBytes: 1000, maxLiveBytes: 100_000, maxOpsPerCommit: 10, liveChanges: true, models: [BOARD, PROSE] } } },
  });
  await callEach(both, [
    ["types_publish", { ...declaring("doc", 10), collections: { [BODY]: { live: PROSE } } }],
    ["pages_publish", { ...publishing({ page: 11, baseVersion: 0, op: 11 }), content: { kind: "type", typeId: "doc", typeVersion: 1 } }],
    ["types_publish", { ...declaring("brd", 12), collections: { [BOARD]: { live: BOARD } } }],
    ["pages_publish", { ...publishing({ page: 13, baseVersion: 0, op: 13 }), content: { kind: "type", typeId: "brd", typeVersion: 1 } }],
  ]);
  expect(failureOf(await call(both, ["board_read", { pageId: uuid(11), view: { kind: "board" } }]))).toMatchObject({
    error: "InvalidParams",
    message: "pageId: this page is of the type doc, which is no board. Read it with doc_read and change it with doc_edit.",
  });
  expect(failureOf(await call(both, ["doc_read", { pageId: uuid(13), view: { kind: "outline" } }]))).toMatchObject({
    error: "InvalidParams",
    message: "pageId: this page is of the type brd, which is no document. Read it with board_read and change it with board_edit.",
  });
});

test("[BOARD-27] the text of the tools of boards is short", () => {
  const [edit = 0, read = 0] = (["board_edit", "board_read"] as const).map((tool) => JSON.stringify(toolInputSchema(tool)).length);

  expect(edit).toBeLessThan(7500);
  expect(read).toBeLessThan(1700);
});
