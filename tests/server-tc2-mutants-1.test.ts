import { docType } from "@agentpages/doc";
import { proseModel } from "@agentpages/prose";
import { DOC_EXPORTS, docCollections, DocReadingSchema, docTabs, ID_PATTERN, PROSE, toBase64, TOOL_SCHEMAS, validate } from "@agentpages/protocol";
import { framedIn } from "@agentpages/renderer";
import { expect, test } from "vitest";
import { agentOf, get, published, started } from "./support/app.ts";
import { DOC_CAPABILITY, docWorld, outcomeOf } from "./support/doc-world.ts";
import { heldRenderer, PICTURE, rendererOf } from "./support/renderer.ts";
import { fakeProcess, type FakeProcess } from "./support/render-process.ts";
import { ADVERTISED, ask, call, HOST_REQUEST, HTML, op, PAGE, publishing, world } from "./support/store.ts";

type TestApp = Awaited<ReturnType<typeof started>>["app"];

const DOWNLOAD = "agentpages/pages/download";
const MD = { format: "md" };
const PDF = { format: "pdf" };
const EMPTY_NAMES = { tabs: [], enums: [], people: [], me: "me" };
const { files: _omittedFiles, ...proseWithoutFiles } = proseModel;
const { files: _omittedCapFiles, ...capabilityWithoutFiles } = DOC_CAPABILITY;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

const insert = (opNumber: number, markdown: string): Record<string, unknown> => ({
  opId: op(opNumber),
  ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown } }],
});

const committing = (opNumber: number, change: Record<string, unknown>): Record<string, unknown> => ({
  opId: op(opNumber),
  scope: "page",
  ops: [change],
});

const waitFor = async (ready: () => boolean): Promise<void> => {
  if (ready()) return;
  await new Promise((resolve) => {
    setTimeout(resolve, 5);
  });
  await waitFor(ready);
};

const drain = async (held: ReturnType<typeof heldRenderer>, count: number): Promise<void> => {
  if (count === 0) return;
  await waitFor(() => held.jobs.length > 5 - count);
  await held.finish();
  await drain(held, count - 1);
};

const deploymentSrc = async (app: TestApp, address: string): Promise<string> => {
  const html = await (await get(app, [address])).text();
  const raw = /id="deployment">(?<held>[^<]*)</u.exec(html)?.groups?.held ?? "{}";
  const parsed: unknown = JSON.parse(raw);
  return isRecord(parsed) && typeof parsed.src === "string" ? parsed.src : "";
};

const finishBrowser = (child: FakeProcess): void => {
  for (const message of [{ kind: "opened" }, { kind: "picture", picture: { ...PICTURE, size: PICTURE.page } }] as const) child.say(message);
  child.end();
};

const runRenderTask = async (
  target: { children: FakeProcess[]; app: TestApp },
  action: Promise<unknown>,
): Promise<{ src: string; result: unknown }> => {
  const index = target.children.length;
  await waitFor(() => target.children.length > index);
  const child = target.children[index] ?? fakeProcess();
  child.say({ kind: "ready" });
  const task = child.got.find(isRecord);
  const src = await deploymentSrc(target.app, String(task?.address));
  finishBrowser(child);
  return { src, result: await action };
};

const worldWithoutFilesModel = async () => {
  const target = world({ ports: { models: new Map([[PROSE, proseWithoutFiles]]) }, config: { capability: DOC_CAPABILITY } });
  await call(target, ["types_publish", { ...docType(HTML, { scriptsOrigin: "https://scripts.example" }), opId: op(80), baseVersion: 0 }]);
  await call(target, ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 81 }), content: { kind: "type", typeId: "doc" } }]);
  await call(target, ["files_put", { opId: op(82), pageId: PAGE, id: "f1", name: "a.docx", mimeType: "application/octet-stream", blob: toBase64(new Uint8Array([1])) }]);
  return target;
};

const secondUpdate = (answer: unknown): string => {
  const commits = isRecord(answer) && Array.isArray(answer.commits) ? answer.commits : [];
  const second: unknown = commits[1];
  const changes = isRecord(second) && Array.isArray(second.changes) ? second.changes : [];
  const change: unknown = changes[0];
  return isRecord(change) && typeof change.update === "string" ? change.update : "";
};

test("[DOC-82] [DOC-22] [DOC-87] protocol document schemas, exports and collections enforce their contracts", () => {
  const missingSince = validate(DocReadingSchema, { view: { kind: "since", revision: 1 }, names: EMPTY_NAMES });
  const extraSince = validate(DocReadingSchema, { view: { kind: "outline" }, names: EMPTY_NAMES, since: [] });
  const badTab = validate(TOOL_SCHEMAS.doc_read.params, { pageId: PAGE, tab: 123, view: { kind: "outline" } });
  const collections = docCollections();

  expect(missingSince).toMatchObject({ ok: false, issues: [{ message: "Expected check" }] });
  expect(extraSince).toMatchObject({ ok: false, issues: [{ message: "Expected check" }] });
  expect(badTab.ok).toBe(false);
  expect(JSON.stringify(badTab)).toContain('the id of a tab, as the view \\"tabs\\" of doc_read lists it, such as \\"main\\"');
  expect(DOC_EXPORTS).toMatchObject({ md: { extension: "md" }, docx: { extension: "docx" } });
  expect(collections.tabs.schema).toMatchObject({
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    properties: { parent: { type: "string", pattern: ID_PATTERN.source } },
  });
});

test("[DOC-22] [DOC-23] docTabs breaks equal-order ties by id and resolves cycles, lassos and missing parents", () => {
  const tiedFirst = docTabs([
    { id: "b", data: { name: "B", order: 1 } },
    { id: "a", data: { name: "A", order: 1 } },
  ]);
  const tiedSecond = docTabs([
    { id: "a", data: { name: "A", order: 1 } },
    { id: "b", data: { name: "B", order: 1 } },
  ]);
  const graphs = docTabs([
    { id: "b", data: { name: "B", order: 1, parent: "c" } },
    { id: "c", data: { name: "C", order: 2, parent: "b" } },
    { id: "a", data: { name: "A", order: 3, parent: "b" } },
    { id: "d", data: { name: "D", order: 4, parent: "missing" } },
    { id: "e", data: { name: "E", order: 5, parent: "d" } },
  ]);

  expect(tiedFirst.map(({ id }) => id)).toStrictEqual(["main", "a", "b"]);
  expect(tiedSecond.map(({ id }) => id)).toStrictEqual(["main", "a", "b"]);
  expect(graphs).toStrictEqual([
    { id: "main", name: "Tab 1" },
    { id: "b", name: "B" },
    { id: "a", name: "A", parent: "b" },
    { id: "c", name: "C" },
    { id: "d", name: "D" },
    { id: "e", name: "E", parent: "d" },
  ]);
});

test("[RENDER-25] framedIn promotes the framed HTML part and rewrites Snapshot-Content-Location", () => {
  const head = [
    "X-Snapshot-Content-Location: https://keep.test",
    "Snapshot-Content-Location: https://outer.test",
    'Content-Type: multipart/related; boundary="BOUND-123"',
    "",
  ].join("\n");
  const outer = "\nContent-Type: text/html\nContent-Location: https://outer.test\n\n<html>outer</html>\n";
  const css = "\nContent-Type: text/css\n\n/* Content-Type: text/html */\n";
  const inner = "\nContent-Type: text/html\nX-Content-Location: https://wrong.test\nContent-Location: https://frame.test/page\n\n<html>inner</html>\n";
  const end = "--\n";
  const archive = [head, outer, css, inner, end].join("--BOUND-123");
  const expectedHead = head.replace("Snapshot-Content-Location: https://outer.test", "Snapshot-Content-Location: https://frame.test/page");

  expect(framedIn(archive)).toBe([expectedHead, inner, outer, css, end].join("--BOUND-123"));
  expect(framedIn("plain text")).toBe("plain text--undefined");
});

test("[RENDER-19] [RENDER-25] render route appends a part hash only when printing a part", async () => {
  const children: FakeProcess[] = [];
  const server = await started({
    types: [docType(HTML, { scriptsOrigin: "https://scripts.example" })],
    startBrowser: () => {
      const child = fakeProcess();
      children.push(child);
      return child;
    },
  });
  await published(server, { content: { kind: "type", typeId: "doc" } });
  const agent = await agentOf(server);
  await agent.callTool({ name: "state_commit", arguments: { pageId: PAGE, ...committing(10, { op: "put", collection: "tabs", id: "t2", data: { name: "Budget", order: 1 } }) } });
  const whole = await runRenderTask({ children, app: server.app }, agent.callTool({ name: "pages_render", arguments: { pageId: PAGE } }));
  const printed = await runRenderTask({ children, app: server.app }, agent.callTool({ name: "pages_export", arguments: { pageId: PAGE, opId: op(11), fileId: "p", name: "P.pdf", format: "pdf", part: "t2" } }));

  expect(whole.src.split("#")).toHaveLength(2);
  expect(printed.src.split("#")).toHaveLength(3);
  expect(printed.src.split("#").at(-1)).toBe("t2");
  await server.app.close();
});

test("[DOC-82] [RENDER-20] doc_read since revision 0 lists all blocks and render download gives its refusal message", async () => {
  const doc = await docWorld();
  await doc.agent("doc_edit", insert(1, "hello"));
  const sinceZero = await doc.agent("doc_read", { view: { kind: "since", revision: 0 } });
  const renderDownload = outcomeOf(await doc.target.view({ method: DOWNLOAD, params: MD, url: doc.url, principal: { kind: "render", pageId: PAGE }, requestId: HOST_REQUEST }));

  expect(sinceZero).toMatchObject({ revision: 1 });
  expect(JSON.stringify(sinceZero)).toContain("hello");
  expect(renderDownload).toMatchObject({ error: "Forbidden", message: "A render downloads nothing." });
});

test("[FILES-15] [FILES-19] export handles empty tabs, lists pdf when printing, and checks exact maxFileBytes", async () => {
  const doc = await docWorld({ renderer: rendererOf(PICTURE).renderer });
  const emptyExport = await doc.agent("pages_export", { opId: op(1), fileId: "empty", name: "Empty.md", format: "md" });
  const unsupported = await doc.agent("pages_export", { opId: op(2), fileId: "bad", name: "Bad.txt", format: "txt" });
  const exactBytes = DOC_CAPABILITY.files.maxFileBytes;
  const exactDoc = await docWorld({ renderer: rendererOf({ ...PICTURE, data: Buffer.alloc(exactBytes).toString("base64") }).renderer });
  const exactPdf = outcomeOf(await ask(exactDoc.target, { method: DOWNLOAD, params: PDF, url: exactDoc.url }));
  const overDoc = await docWorld({ renderer: rendererOf({ ...PICTURE, data: Buffer.alloc(exactBytes + 1).toString("base64") }).renderer });
  const overPdf = outcomeOf(await ask(overDoc.target, { method: DOWNLOAD, params: PDF, url: overDoc.url }));

  expect(emptyExport).toMatchObject({ file: { id: "empty", mimeType: "text/markdown" } });
  expect(unsupported).toMatchObject({ error: "InvalidParams", message: "format: this page is not saved as txt. There are: md, docx, pdf, png." });
  expect(exactPdf).toMatchObject({ mimeType: "application/pdf" });
  expect(overPdf).toMatchObject({
    error: "LimitExceeded",
    message: `The file of ${String(exactBytes + 1)} bytes is larger than maxFileBytes ${String(exactBytes)}. Split the text into more tabs or export one part at a time, and save each.`,
  });
});

test("[FILES-15] markdown export does not wait behind a full PDF print queue", async () => {
  const held = heldRenderer();
  const doc = await docWorld({ renderer: held.renderer });
  const prints = [1, 2, 3, 4, 5].map((index) => doc.agent("pages_export", { opId: op(index), fileId: `p${index}`, name: `P${index}.pdf`, format: "pdf" }));
  await waitFor(() => held.jobs.length === 1);
  const fastMd = await doc.agent("pages_export", { opId: op(20), fileId: "fast", name: "Fast.md", format: "md" });
  await drain(held, 5);
  await Promise.all(prints);

  expect(fastMd).toMatchObject({ file: { id: "fast", mimeType: "text/markdown" } });
});

test("[FILES-15] [FILES-17] HTML pages and models without file converters refuse export and import cleanly", async () => {
  const htmlTarget = world({ ports: { models: new Map([[PROSE, proseModel]]) }, config: { capability: DOC_CAPABILITY } });
  await call(htmlTarget, ["pages_publish", publishing({ page: 1, baseVersion: 0, op: 1 })]);
  const htmlExport = outcomeOf(await call(htmlTarget, ["pages_export", { opId: op(2), pageId: PAGE, fileId: "x", name: "x.md", format: "md" }]));
  const htmlImport = outcomeOf(await call(htmlTarget, ["doc_import", { opId: op(3), pageId: PAGE, fileId: "missing", id: "t2" }]));
  const noFilesTarget = await worldWithoutFilesModel();
  const noFilesExport = outcomeOf(await call(noFilesTarget, ["pages_export", { opId: op(83), pageId: PAGE, fileId: "x", name: "x.md", format: "md" }]));
  const noFilesImport = outcomeOf(await call(noFilesTarget, ["doc_import", { opId: op(84), pageId: PAGE, fileId: "f1", id: "t2" }]));

  expect(htmlExport).toMatchObject({ error: "InvalidParams" });
  expect(JSON.stringify(htmlExport)).toContain("format: this page is not saved as md");
  expect(htmlImport).toMatchObject({ error: "InvalidParams" });
  expect(noFilesExport).toMatchObject({ error: "InvalidParams" });
  expect(JSON.stringify(noFilesExport)).toContain("format: the view of the page makes this file in a browser, and this Store has none.");
  expect(noFilesImport).toMatchObject({ error: "InvalidParams", message: "Documents make no tabs of files here." });
});

test("[DOC-89] [FILES-17] doc_import trims only the last extension, caps tab names at 100 chars, rejects conflicts, and reports body revision", async () => {
  const doc = await docWorld();
  await doc.agent("doc_edit", insert(1, "Hello"));
  await doc.agent("pages_export", { opId: op(2), fileId: "word", name: "Plan.v2.docx", format: "docx" });
  await doc.agent("pages_export", { opId: op(3), fileId: "long", name: `${"a".repeat(105)}.docx`, format: "docx" });
  await doc.agent("doc_import", { opId: op(4), fileId: "word", id: "t2" });
  const conflict = await doc.agent("doc_import", { opId: op(5), fileId: "word", id: "t2" });
  await doc.agent("doc_import", { opId: op(6), fileId: "long", id: "t3" });
  await doc.agent("doc_edit", insert(7, "World"));
  await doc.agent("pages_export", { opId: op(8), fileId: "word2", name: "Next.docx", format: "docx" });
  const update = secondUpdate(await doc.agent("state_commits", { scope: "page", since: 0 }));
  const seeded = await doc.agent("state_commit", committing(9, { op: "merge", collection: "body", id: "t4", update }));
  const merged = await doc.agent("doc_import", { opId: op(10), fileId: "word2", id: "t4" });
  const tabs = await doc.agent("doc_read", { view: { kind: "tabs" } });

  expect(seeded).toMatchObject({ commit: { seq: 5 } });
  expect(conflict).toMatchObject({ error: "Conflict" });
  expect(merged).toMatchObject({ revision: 2 });
  expect(tabs).toMatchObject({ text: `@main Tab 1\n@t2 Plan.v2\n@t3 ${"a".repeat(100)}\n@t4 Next` });
});

const asking = (method: string) => ({ method, params: { opId: op(1), fileId: "x", name: "x.md", format: "md", id: "t2" }, url: "https://pages.test/p/a/b", principal: { kind: "anonymous" as const }, requestId: HOST_REQUEST });

test("[FILES-14] [FILES-15] export is a view method exactly when files and state are advertised, and import when prose is too", async () => {
  const noProse = world({ config: { capability: { ...ADVERTISED, files: { maxFileBytes: 1024 } } } });
  const noFiles = world({ ports: { models: new Map([[PROSE, proseModel]]) }, config: { capability: capabilityWithoutFiles } });
  const answers = [await noProse.view(asking("agentpages/pages/export")), await noProse.view(asking("agentpages/doc/import")), await noFiles.view(asking("agentpages/pages/export"))];

  expect(answers.map(({ kind }) => kind)).toStrictEqual(["failure", "unknown-method", "unknown-method"]);
});
