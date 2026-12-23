import { type JsonObject, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Client } from "@modelcontextprotocol/client";
import { expect, test } from "vitest";
import { agentOf, called, started, type Server } from "./support/app.ts";
import { type Call, DOC_TYPE, docEdit, docRead, NEW_DOCUMENT, textIn, writing } from "./support/documents.ts";
import { isObject } from "./support/json.ts";
import { ALICE, HTML, inTurn, op, PAGE, resultOf, uuid, world } from "./support/store.ts";

const START = "We ship on **Friday** if the checks pass.\n\n## Risks\n\n- Servers\n    - The old one\n\n::pending[Next: what to do]";

const said = async (server: Server, call: Call): Promise<string> => textIn(await called(server, call));

const markdownOf = async (server: Server): Promise<string> =>
  (await said(server, docRead({ kind: "document" }))).split("\n").filter((line) => !line.startsWith("@")).join("\n");

/** The id and the hash on the line with some words. */
const lineWith = async (server: Server, words: string): Promise<{ id: string; hash: string }> => {
  const outline = await said(server, docRead({ kind: "outline" }));
  const { id = "", hash = "" } = new RegExp(`^@(?<id>\\w+) (?<hash>[0-9a-f]{8}) .*${words}`, "mu").exec(outline)?.groups ?? {};
  return { id, hash };
};

/** A server with a document that says this. */
const withDocument = async (markdown?: string): Promise<Server> => {
  const server = await started({ types: [DOC_TYPE] });
  await called(server, NEW_DOCUMENT);
  if (markdown !== undefined) await called(server, writing(2, markdown));
  return server;
};

const failureIn = async (server: Server, call: Call): Promise<Record<string, unknown>> => {
  const answer = await called(server, call);
  if (!isObject(answer) || !("error" in answer)) throw new Error("It did not fail.");
  return answer;
};

const firstIn = (text: unknown, pattern: RegExp): string => pattern.exec(String(text))?.[1] ?? "";

test("[DOC-73] [DOC-78] [PROSE-5] writes it, rewords a quote and fills a pending block, and reads it back", async () => {
  const server = await withDocument();
  const first = await called(server, writing(2, START));
  const { id } = await lineWith(server, "pending");
  const second = await called(
    server,
    docEdit(3, { op: "replace", target: { find: "Friday" }, content: { text: "Monday" } }, { op: "replace", target: { blocks: [id] }, content: { markdown: "## Next\n\nAsk Ana." } }),
  );

  expect([first, second]).toMatchObject([{ seq: 1, revision: 1, notices: [] }, { seq: 2, revision: 2, notices: [] }]);
  await expect(markdownOf(server)).resolves.toBe("We ship on **Monday** if the checks pass.\n## Risks\n- Servers\n  - The old one\n## Next\nAsk Ana.");
  await expect(called(server, docRead({ kind: "outline" }))).resolves.toMatchObject({ revision: 2 });
});

test("[PROSE-7] is told the id and the hash of each block it wrote, with which it goes on", async () => {
  const server = await withDocument();
  const made = await said(server, writing(2, "# One\n\ntwo"));
  const [id, hash] = [firstIn(made, /^@(\w+) .* two$/mu), firstIn(made, /([0-9a-f]{8}) two$/mu)];
  const gone = await said(server, docEdit(3, { op: "delete", target: { blocks: [id] }, ifHash: hash }));

  expect(made).toMatch(/^@\w+ [0-9a-f]{8} # One\n@\w+ [0-9a-f]{8} two$/u);
  expect(gone).toBe(`@gone ${id}`);
  await expect(markdownOf(server)).resolves.toBe("# One");
});

test("[PROSE-4] reads a document that has no text yet as empty, and is told how to start", async () => {
  const server = await withDocument();
  await expect(called(server, docRead({ kind: "outline" }))).resolves.toStrictEqual({
    revision: 0,
    text: expect.stringMatching(/^@root [0-9a-f]{8}\nThe document has no text yet\. Insert some at \{ "root": true \}\.$/u) as unknown,
  });
  await expect(called(server, docEdit(2, { op: "replace", target: { find: "x" }, content: { text: "y" } }))).resolves.toMatchObject({ error: "Conflict", code: "find_none" });
});

test("[DOC-75] [PROSE-9] [PROSE-11] [ERR-4] is refused what it has not read, sees what is there, and then does it", async () => {
  const server = await withDocument(START);
  const { id } = await lineWith(server, "Servers");
  const cut = { op: "delete", target: { blocks: [id] } };
  const { current, message, ...rest } = await failureIn(server, docEdit(3, { op: "replace", target: { find: "pass" }, content: { text: "fail" } }, cut));
  const hash = firstIn(message, /ifHash: "([0-9a-f]{8})"/u);

  expect(rest).toStrictEqual({ error: "InvalidParams", code: "guard_missing", opIndex: 1, requestId: expect.any(String) as unknown, retryable: false });
  expect(current).toMatch(/^@\w+ [0-9a-f]{8}\n- Servers\n@\w+ [0-9a-f]{8}\n {2}- The old one$/u);
  await expect(markdownOf(server)).resolves.toContain("checks pass");
  await expect(called(server, docEdit(4, { ...cut, ifHash: "00000000" }))).resolves.toMatchObject({ error: "Conflict", code: "guard_mismatch", opIndex: 0, current });
  await expect(called(server, docEdit(5, { ...cut, ifHash: hash }))).resolves.toMatchObject({ revision: 2 });
  await expect(markdownOf(server)).resolves.not.toContain("Servers");
});

test.each([
  { code: "find_none", error: "Conflict", edit: { op: "delete", target: { find: "Sunday" } } },
  { code: "find_repeats", error: "InvalidParams", edit: { op: "delete", target: { find: "s" } } },
  { code: "block_gone", error: "Conflict", edit: { op: "delete", target: { blocks: ["none"] }, force: true } },
  { code: "not_inline", error: "InvalidParams", edit: { op: "replace", target: { find: "Friday" }, content: { markdown: "# a\n\nb" } } },
])("[PROSE-11] is refused with the code $code", async ({ code, error, edit }) => {
  const server = await withDocument(START);
  await expect(called(server, docEdit(3, edit))).resolves.toMatchObject({ code, error, opIndex: 0 });
});

test("[PROSE-11] is refused two ops on the same words, and blocks that do not follow each other", async () => {
  const server = await withDocument(START);
  const [first, last] = [await lineWith(server, "We ship"), await lineWith(server, "Servers")];
  const overlapping = await called(server, docEdit(3, { op: "delete", target: { find: "We ship" } }, { op: "delete", target: { blocks: [first.id] }, force: true }));
  const apart = await called(server, docEdit(4, { op: "replace", target: { blocks: [first.id, last.id] }, content: { text: "x" }, force: true }));

  expect([overlapping, apart]).toMatchObject([{ code: "overlap", error: "InvalidParams" }, { code: "blocks_apart", error: "InvalidParams" }]);
});

test("[PROSE-6] finds words by their number, or in a block or a section", async () => {
  const server = await withDocument();
  await called(server, writing(2, "one two\n\n# Part\n\none two"));
  const { id } = await lineWith(server, "Part");
  const reword = (opNumber: number, target: object): Promise<unknown> => called(server, docEdit(opNumber, { op: "replace", target, content: { text: "x" } }));
  await inTurn([reword(3, { find: "two", nth: 2 }), reword(4, { find: "one", within: id })], (done) => done);

  await expect(markdownOf(server)).resolves.toBe("one two\n# Part\nx x");
});

test("[DOC-84] [PROSE-8] is told of the style an edit dropped, and of one that changed nothing", async () => {
  const server = await withDocument(START);
  const dropped = await called(server, docEdit(3, { op: "replace", target: { find: "Friday" }, content: { markdown: "Monday" } }));
  const idle = await called(server, docEdit(4, { op: "replace", target: { find: "Monday" }, content: { text: "Monday" } }));

  expect(dropped).toMatchObject({ notices: ["This dropped bold. `text` keeps the style of words it changes."] });
  expect(idle).toMatchObject({ error: "InvalidParams", code: "no_change", opIndex: 0, message: "This changes nothing: the document says already what you send. If that is what you want, it is done." });
});

test.each([
  ["delete", 'ops[0]: must be an object whose op is "insert", "split", "join", "move", "replace", "delete", "set", "format", "accept" or "reject", such as { "op": "insert", "at": { "find": "…" }, "side": "before", "content": { "markdown": "…" } }, not the text "delete".'],
  [{ op: "wrap" }, 'ops[0].op: must be "insert", "split", "join", "move", "replace", "delete", "set", "format", "accept" or "reject", not the text "wrap".'],
  [{ op: "delete", target: { find: "a" }, style: 1 }, 'ops[0].style: there is no such field in op "delete". The fields are op, target, detach?, ifHash?, force?.'],
  [{ op: "replace", target: { find: "a" } }, 'ops[0].content: missing. It must be { "markdown": "…" } or { "text": "…" }.'],
  [{ op: "delete", target: { find: "a", nht: 2 } }, "ops[0].target.nht: there is no such field. Did you mean nth?"],
  [{ op: "delete", target: { words: "a" } }, 'ops[0].target: must be { "find": "…" }, { "blocks": ["…"] } or { "root": true }, not an object with words.'],
  [{ op: "delete", target: { find: "a", blocks: ["b"] } }, "ops[0].target.blocks: there is no such field. The fields are find, nth?, all?, within?."],
  [{ op: "replace", target: { root: true }, content: "a" }, 'ops[0].content: must be { "markdown": "…" } or { "text": "…" }, not the text "a".'],
  [{ op: "insert", at: { root: true }, side: "in", content: { text: "a" } }, 'ops[0].side: must be "before", "after", "start" or "end", not the text "in".'],
  [
    { op: "delete", target: { blocks: ["b"] }, ifHash: { b: "00000000" } },
    "ops[0].ifHash: must be the hash of the block as you read it, or a list of one for each block, not an object with b.",
  ],
])("[DOC-83] [PROSE-10] is refused %j by name, with what there is", async (edit, message) => {
  const server = await withDocument();
  await expect(called(server, docEdit(2, edit))).resolves.toStrictEqual({ error: "InvalidParams", message, opIndex: 0, requestId: expect.any(String) as unknown, retryable: false });
});

test("[PROSE-10] is told what is wrong with an op before that the page is not there or is no document", async () => {
  const server = await started();
  const [wrong, right] = [docEdit(2, { op: "delete" }), docEdit(2, { op: "delete", target: { find: "a" } })];
  const missing = [await called(server, wrong), await called(server, right)];
  await called(server, ["pages_publish", { opId: op(1), pageId: PAGE, baseVersion: 0, title: "Plan", content: { kind: "html", html: HTML } }]);

  expect(missing).toMatchObject([{ error: "InvalidParams", message: expect.stringContaining("ops[0].target: missing") as unknown }, { error: "NotFound" }]);
  await expect(called(server, right)).resolves.toMatchObject({ message: expect.stringContaining("is HTML, not a document") as unknown });
});

test("[PROSE-10] [STORE-9] is refused an unknown view, and a field the tool does not have", async () => {
  const server = await withDocument();
  await expect(called(server, docRead({ kind: "changes" }))).resolves.toMatchObject({ message: 'view.kind: must be "outline", "document", "block", "search", "since" or "tabs", not the text "changes".' });
  await expect(called(server, docRead({ kind: "outline", of: "x" }))).resolves.toMatchObject({ message: 'view.of: there is no such field in kind "outline". The fields are kind.' });
  await expect(called(server, ["doc_read", { pageId: PAGE, view: { kind: "outline" }, later: "x" }])).resolves.toMatchObject({ message: "later: there is no such field. The fields are pageId, tab?, revision?, view." });
});

test("[DOC-79] [REL-2] [REL-26] makes an edit once however often it is sent, and the log says which commit it was", async () => {
  const server = await withDocument();
  const [first, again] = [await called(server, writing(2, "once")), await called(server, writing(2, "once"))];
  const logged = server.logs.filter((record) => JSON.stringify(record).includes("doc_edit"));

  expect(again).toStrictEqual(first);
  await expect(markdownOf(server)).resolves.toBe("once");
  expect(logged).toMatchObject([{ seq: 1, opId: op(2), pageId: PAGE, outcome: "ok" }, { seq: 1 }]);
  expect(JSON.stringify(logged)).not.toContain("once");
});

test("[LIVE-9] reads a document somebody brought back", async () => {
  const server = await withDocument();
  await inTurn([writing(2, "then"), docEdit(3, { op: "replace", target: { find: "then" }, content: { text: "now" } })], (call) => called(server, call));
  await called(server, ["state_commit", { opId: op(4), pageId: PAGE, scope: "page", ops: [{ op: "restore", collection: "body", id: "main", revision: 1, ifRevision: 2 }] }]);

  await expect(called(server, docRead({ kind: "document" }))).resolves.toMatchObject({ revision: 3, text: expect.stringContaining("then") as unknown });
});

const OTHER_TYPES: [string, JsonObject][] = [
  ["deck", { slides: { schema: {} } }],
  ["letters", { body: { schema: {} } }],
];

test("[PROSE-4] a page that is no document says what it is and what to call instead, and a page that is not there is not found", async () => {
  const server = await started();
  await called(server, ["pages_publish", { opId: op(1), pageId: PAGE, baseVersion: 0, title: "Page", content: { kind: "html", html: HTML } }]);
  const html = "pageId: this page is HTML, not a document. Read it with pages_get and change it with pages_publish.";

  await expect(called(server, docRead({ kind: "outline" }))).resolves.toMatchObject({ error: "InvalidParams", message: html });
  await expect(called(server, writing(2, "x"))).resolves.toMatchObject({ error: "InvalidParams", message: html });
  await expect(called(server, ["doc_read", { pageId: op(7), view: { kind: "outline" } }])).resolves.toMatchObject({ error: "NotFound" });
});

test.each(OTHER_TYPES)("[PROSE-4] a page of the type %s is no document", async (typeId, collections) => {
  const server = await started();
  await called(server, ["types_publish", { ...DOC_TYPE, typeId, collections, opId: op(3), baseVersion: 0 }]);
  await called(server, ["pages_publish", { opId: op(1), pageId: PAGE, baseVersion: 0, title: "Page", content: { kind: "type", typeId } }]);

  await expect(called(server, writing(2, "x"))).resolves.toMatchObject({
    error: "InvalidParams",
    message: `pageId: this page is of the type ${typeId}, which is no document. Read it with state_list and change it with state_commit.`,
  });
});

test("[PAGES-22] a page published without the version of its type is of the newest, then and later, and one of a type that is not there is not found", async () => {
  const server = await started({ types: [DOC_TYPE] });
  const missing = await called(server, ["pages_publish", { ...NEW_DOCUMENT[1], content: { kind: "type", typeId: "none" } }]);
  await called(server, NEW_DOCUMENT);
  const first = await called(server, ["pages_get", { pageId: PAGE }]);
  await called(server, ["types_publish", { ...DOC_TYPE, typeId: "other", opId: op(3), baseVersion: 0 }]);
  await called(server, ["types_publish", { ...DOC_TYPE, typeId: "other", opId: op(4), baseVersion: 1 }]);
  const other = { pageId: op(9), baseVersion: 0, title: "Page", content: { kind: "type", typeId: "other" } };
  await called(server, ["pages_publish", { ...other, opId: op(5) }]);

  expect(missing).toMatchObject({ error: "NotFound" });
  expect(first).toMatchObject({ content: { kind: "type", typeId: "doc", typeVersion: 1 } });
  await expect(called(server, ["pages_get", { pageId: op(9) }])).resolves.toMatchObject({ content: { typeVersion: 2 } });
});

const stepsIn = (instructions = ""): string[] => instructions.split("\n").filter((line) => /^\d\. /u.test(line));

/** What an agent that does as it is told sends: the JSON of a step. */
const toldIn = (step = "", field = ""): unknown => JSON.parse(new RegExp(`\`${field}: (.+?)\``, "u").exec(step)?.[1] ?? "null");

const resultIn = async (agent: Client, [name, input]: Call): Promise<Record<string, unknown>> => {
  const { isError, structuredContent } = await agent.callTool({ name, arguments: input });
  if (isError === true || !isObject(structuredContent)) throw new Error(JSON.stringify(structuredContent));
  return structuredContent;
};

test("[PROSE-3] a Store without the model lists no tool of documents", async () => {
  const server = world();

  expect(server.tools.filter((name) => name.startsWith("doc_"))).toStrictEqual([]);
  await expect(server.call({ tool: "doc_read", input: {}, principal: ALICE })).resolves.toMatchObject({ kind: "unknown-method" });
});

test("[PROSE-1] [PROSE-2] an agent that does just what the instructions of the server say makes a document", async () => {
  const server = await started({ types: [DOC_TYPE] });
  const agent = await agentOf(server);
  const [publish, write, give] = stepsIn(agent.getInstructions());
  const page = await resultIn(agent, ["pages_publish", { opId: op(1), pageId: PAGE, title: "Plan", baseVersion: toldIn(publish, "baseVersion"), content: toldIn(publish, "content") }]);
  const made = await resultIn(agent, ["doc_edit", { opId: op(2), pageId: PAGE, ops: toldIn(write, "ops") }]);

  expect([page.url, give]).toStrictEqual([expect.stringMatching(/^http/u), "3. Give the person the `url`."]);
  expect(made).toMatchObject({ revision: 1, text: expect.stringMatching(/^@\w+ [0-9a-f]{8} …$/u) as unknown, notices: [] });
});

const store = (id: string, opNumber: number): Call => ["files_put", { opId: op(opNumber), pageId: PAGE, id, name: id, mimeType: "text/csv", blob: "YQ==" }];

test("[DOC-45] [DOC-47] [PROSE-54] a picture or a chart of a file that the page does not have is refused with the id of the file, and saved once it has it", async () => {
  const server = await withDocument("start");
  const picture = docEdit(3, { op: "insert", at: { root: true }, side: "end", content: { markdown: "![A dot](file:dot-png)" } });
  const chart = docEdit(4, { op: "insert", at: { root: true }, side: "end", content: { markdown: '```chart\n{"mark": "line", "x": "Month", "y": ["Sales"], "file": "sales-csv"}\n```' } });

  await expect(failureIn(server, picture)).resolves.toMatchObject({ error: "Conflict", code: "file_none", message: expect.stringContaining("no file `dot-png`") as unknown });
  await expect(failureIn(server, chart)).resolves.toMatchObject({ message: expect.stringContaining("no file `sales-csv`") as unknown });
  await inTurn([store("dot-png", 5), store("sales-csv", 6)], (call) => called(server, call));
  await expect(called(server, picture)).resolves.toMatchObject({ revision: 2 });
  await expect(called(server, chart)).resolves.toMatchObject({ revision: 3 });
});

test("[DOC-54] [PROSE-55] an agent shows a page it owns by its id, which the Store writes as the page's link; another id is refused", async () => {
  const server = await withDocument("start");
  const other = uuid(2);
  const published = await called(server, ["pages_publish", { opId: op(7), pageId: other, baseVersion: 0, title: "Sales", content: { kind: "html", html: HTML } }]);
  const { url } = resultOf(TOOL_SCHEMAS.pages_publish.result, { kind: "result", result: published });
  await called(server, docEdit(8, { op: "insert", at: { root: true }, side: "end", content: { markdown: `::page{id=${other}}` } }));

  await expect(markdownOf(server)).resolves.toBe(`start\n::page{url="${url}"}`);
  await expect(failureIn(server, docEdit(9, { op: "insert", at: { root: true }, side: "end", content: { markdown: `::page{id=${uuid(3)}}` } }))).resolves.toMatchObject({ error: "NotFound", code: "page_none" });
});
