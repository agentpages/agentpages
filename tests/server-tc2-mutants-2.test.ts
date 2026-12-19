import type { Client, Files } from "@agentpages/client";
import { proseModel } from "@agentpages/prose";
import { PROSE } from "@agentpages/protocol";
import { createRenderer } from "@agentpages/renderer";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { AT, connected } from "./support/client.ts";
import { DOC_CAPABILITY, docWorld, outcomeOf } from "./support/doc-world.ts";
import { fakeProcess, JOB, LIMITS, pass, succeed } from "./support/render-process.ts";
import { PICTURE } from "./support/renderer.ts";
import { call, declaring, op, PAGE, publishing, uuid, world } from "./support/store.ts";

const EXPORTED = { id: "out", name: "Out.md", mimeType: "text/markdown", size: 12, updatedAt: AT, updatedBy: { kind: "agent" } };

const filesOf = (client: Client): Files => {
  if (client.files === undefined) throw new Error("The client has no files feature.");
  return client.files;
};

test("[DOC-87] [DOC-89] client files export and import send their methods and params with generated opIds", async () => {
  const { host, client } = await connected();
  const files = filesOf(client);
  const exported = files.export({ fileId: "out", name: "Out.md", format: "md", part: "main" });
  const exportReq = await host.answer("agentpages/pages/export", { file: EXPORTED, losses: ["dropped"] });
  const imported = files.import({ fileId: "word", id: "t2", name: "Notes" });
  const importReq = await host.answer("agentpages/doc/import", { seq: 3, revision: 1, notices: ["trimmed"] });

  expect(exportReq.params).toStrictEqual({ opId: uuid(1), fileId: "out", name: "Out.md", format: "md", part: "main" });
  expect(await exported).toStrictEqual({ ok: true, value: { file: EXPORTED, losses: ["dropped"] } });
  expect(importReq.params).toStrictEqual({ opId: uuid(2), fileId: "word", id: "t2", name: "Notes" });
  expect(await imported).toStrictEqual({ ok: true, value: { seq: 3, revision: 1, notices: ["trimmed"] } });
});

test("[DOC-22] [DOC-89] importing a Word file places the new tab after the highest existing tab order", async () => {
  const doc = await docWorld();
  await doc.agent("doc_edit", { opId: op(1), ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown: "Hello" } }] });
  await doc.agent("state_commit", { opId: op(2), scope: "page", ops: [{ op: "put", collection: "tabs", id: "t2", data: { name: "Second", order: 5 } }] });
  await doc.agent("pages_export", { opId: op(3), fileId: "hello", name: "Hello.docx", format: "docx" });
  await doc.agent("doc_import", { opId: op(4), fileId: "hello", id: "t3" });

  await expect(doc.agent("state_get", { scope: "page", collection: "tabs", id: "t3" })).resolves.toMatchObject({ document: { data: { name: "Hello", order: 6 } } });
  await expect(doc.agent("doc_read", { view: { kind: "tabs" } })).resolves.toMatchObject({ text: "@main Tab 1\n@t2 Second\n@t3 Hello" });
});

test("[DOC-22] [DOC-37] invalid tab records and agent-written people records are ignored when reading document names", async () => {
  const target = world({ ports: { models: new Map([[PROSE, proseModel]]) }, config: { capability: DOC_CAPABILITY } });
  await call(target, ["types_publish", { ...declaring("loose", 1), collections: { body: { live: PROSE }, tabs: { schema: { type: "object" } }, people: { schema: { type: "object" } } } }]);
  await call(target, ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 2 }), content: { kind: "type", typeId: "loose" } }]);
  await call(target, ["state_commit", { pageId: PAGE, scope: "page", opId: op(3), ops: [{ op: "put", collection: "tabs", id: "bad", data: { wrong: 1 } }, { op: "put", collection: "people", id: "a1", data: { name: "Bot" } }] }]);
  const read = outcomeOf(await call(target, ["doc_read", { pageId: PAGE, view: { kind: "tabs" } }]));
  const edit = outcomeOf(await call(target, ["doc_edit", { pageId: PAGE, opId: op(4), ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown: ":mention[]{id=a1}" } }] }]));

  expect(read).toStrictEqual({ revision: 0, text: "@main Tab 1" });
  expect(edit).toMatchObject({ notices: [expect.stringContaining("a1")] });
});

describe("renderer print option", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    return () => vi.useRealTimers();
  });

  test.each<{ name: string; asked: Pick<Parameters<ReturnType<typeof createRenderer>["render"]>[0], "print" | "part">; told: unknown }>([
    { name: "the page passes print true", asked: { print: "page" }, told: true },
    { name: "what the view lays out passes the part", asked: { print: { as: "png" }, part: "s2" }, told: { as: "png", part: "s2" } },
    { name: "all that the view lays out with notes passes no part", asked: { print: { as: "pdf", notes: true } }, told: { as: "pdf", notes: true } },
  ])("[RENDERER-1] [DOC-88] [VIEW-21] a print of $name to the render process", async ({ asked, told }) => {
    const child = fakeProcess();
    const renderer = createRenderer({ limits: LIMITS, address: () => "https://pages.test/print", start: () => child });
    const rendered = renderer.render({ ...JOB, ...asked });
    await pass();
    await succeed({ renderer, processes: [child] });

    expect(child.got).toStrictEqual([{ address: "https://pages.test/print", settleTimeoutMs: 10_000, viewport: JOB.viewport, theme: "dark", y: 40, print: told }]);
    await expect(rendered).resolves.toMatchObject({ kind: "picture", picture: PICTURE });
  });

  test("[RENDERER-1] [VIEW-6] an export passes the format and the part to the render process", async () => {
    const child = fakeProcess();
    const renderer = createRenderer({ limits: LIMITS, address: () => "https://pages.test/print", start: () => child });
    const rendered = renderer.render({ ...JOB, export: "pptx", part: "s2" });
    await pass();
    await succeed({ renderer, processes: [child] });

    expect(child.got).toMatchObject([{ export: { format: "pptx", part: "s2" } }]);
    expect(child.got[0]).not.toHaveProperty("print");
    await expect(rendered).resolves.toMatchObject({ kind: "picture" });
  });
});
