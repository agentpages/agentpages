import { fromBase64, METHOD_SCHEMAS, type PagesDownloadResult } from "@agentpages/protocol";
import type { Ports, RateRequest, Renderer } from "@agentpages/server";
import JSZip from "jszip";
import { expect, test } from "vitest";
import { DOC_CAPABILITY, type DocWorld, docWorld, outcomeOf } from "./support/doc-world.ts";
import { PICTURE, rendererOf } from "./support/renderer.ts";
import { ask, HOST_REQUEST, op, PAGE, resultOf, saved } from "./support/store.ts";

const DOWNLOAD = "agentpages/pages/download";

const MD = { format: "md" };
const PDF = { format: "pdf" };

const insert = (opNumber: number, markdown: string): Record<string, unknown> => ({ opId: op(opNumber), ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown } }] });

const committing = (opNumber: number, change: Record<string, unknown>): Record<string, unknown> => ({ opId: op(opNumber), scope: "page", ops: [change] });

/** A document with one line, which anyone with its link may read and nobody may write. */
const readable = async (ports: Partial<Pick<Ports, "renderer" | "limiter">> = {}): Promise<DocWorld> => {
  const doc = await docWorld(ports);
  await doc.agent("doc_edit", insert(1, "We ship on <u>Friday</u>"));
  await doc.agent("pages_set_access", { opId: op(2), access: "link-read" });
  return doc;
};

/** What someone without an account, who holds the link of the page, is answered. */
const asAnyone = async ({ target, url }: DocWorld, request: { method: string; params: unknown }): Promise<unknown> => outcomeOf(await ask(target, { ...request, url }));

const downloaded = async ({ target, url }: DocWorld, params: unknown): Promise<PagesDownloadResult> =>
  resultOf(METHOD_SCHEMAS[DOWNLOAD].result, await ask(target, { method: DOWNLOAD, params, url }));

const textOf = ({ blob }: PagesDownloadResult): string => new TextDecoder().decode(fromBase64(blob));

/** The text of every part of a Word file, its properties too. */
const partsOf = async ({ blob }: PagesDownloadResult): Promise<string> => {
  const zip = await JSZip.loadAsync(fromBase64(blob));
  return (await Promise.all(Object.values(zip.files).map((file) => file.async("string")))).join("\n");
};

test("[FILES-18] [FILES-19] [ACCESS-5] [DOC-87] [DOC-88] a reader without an account gets each format, and the Store holds what it held", async () => {
  const doc = await readable({ renderer: rendererOf(PICTURE).renderer });
  const before = await saved(doc.target.storage);
  const [markdown, word, pdf] = [await downloaded(doc, MD), await downloaded(doc, { format: "docx" }), await downloaded(doc, PDF)];

  expect([markdown.mimeType, markdown.losses, textOf(markdown)]).toStrictEqual(["text/markdown", ["Underlines were dropped."], "We ship on Friday"]);
  expect(word).toMatchObject({ mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", losses: [] });
  await expect(partsOf(word)).resolves.toContain("We ship on ");
  expect(pdf).toStrictEqual({ blob: PICTURE.data, mimeType: "application/pdf", losses: [] });
  await expect(saved(doc.target.storage)).resolves.toStrictEqual(before);
});

test("[ACCESS-5] [FILES-19] a reader downloads a page, and neither saves a file of it nor imports one", async () => {
  const doc = await readable();
  const answers = [
    await asAnyone(doc, { method: "agentpages/pages/export", params: { opId: op(3), fileId: "x", name: "x.md", ...MD } }),
    await asAnyone(doc, { method: "agentpages/doc/import", params: { opId: op(4), fileId: "x", id: "t2" } }),
  ];

  expect(answers).toMatchObject([{ error: "Forbidden" }, { error: "Forbidden" }]);
});

test("[ACCESS-4] [ACCESS-8] [FILES-19] nobody but its owner downloads a private page, nor one whose link they do not hold", async () => {
  const { renderer, jobs } = rendererOf(PICTURE);
  const doc = await readable({ renderer });
  const withoutLink = await asAnyone({ ...doc, url: `${doc.url}x` }, { method: DOWNLOAD, params: PDF });
  await doc.agent("pages_set_access", { opId: op(3), access: "private" });
  const answers = [withoutLink, await asAnyone(doc, { method: DOWNLOAD, params: MD }), await asAnyone(doc, { method: DOWNLOAD, params: PDF })];

  expect(answers).toMatchObject(answers.map(() => ({ error: "Forbidden" })));
  expect(jobs).toStrictEqual([]);
  await expect(doc.viewer("alice", { method: DOWNLOAD, params: MD })).resolves.toMatchObject({ mimeType: "text/markdown" });
});

test("[FILES-20] a download holds no comment, earlier text, other tab or name of who wrote", async () => {
  const doc = await docWorld();
  await doc.agent("doc_edit", insert(1, "Earlier words"));
  await doc.agent("state_commit", committing(2, { op: "delete", collection: "body", id: "main" }));
  await doc.agent("doc_edit", insert(3, "Words of now"));
  await doc.agent("state_commit", committing(4, { op: "put", collection: "tabs", id: "t2", data: { name: "Secret tab", order: 1 } }));
  await doc.agent("doc_edit", { ...insert(5, "Other words"), tab: "t2" });
  await doc.viewer("ann", { method: "agentpages/state/commit", params: committing(6, { op: "put", collection: "people", id: "ann", data: { name: "Ann Writer" } }) });
  await doc.target.host({ operation: "comments_start", input: { url: doc.url, opId: op(7), body: "Between us" }, principal: { kind: "viewer", subject: "ann", name: "Ann Writer" }, requestId: HOST_REQUEST });
  const threads = await doc.agent("comments_list", {});
  const files = [textOf(await downloaded(doc, MD)), await partsOf(await downloaded(doc, { format: "docx" }))].join("\n");

  expect(JSON.stringify(threads)).toContain("Between us");
  expect(files.match(/Words of now/gu)).toHaveLength(2);
  expect(files).not.toMatch(/Earlier|Secret|Other words|Between us|Ann|ann\b|alice/u);
});

test("[FILES-20] [FILES-15] a tab that was deleted is not downloaded, though its text is kept", async () => {
  const doc = await docWorld();
  await doc.agent("state_commit", committing(1, { op: "put", collection: "tabs", id: "t2", data: { name: "Draft", order: 1 } }));
  await doc.agent("doc_edit", { ...insert(2, "Gone words"), tab: "t2" });
  const there = textOf(await downloaded(doc, { ...MD, part: "t2" }));
  await doc.agent("state_commit", committing(3, { op: "delete", collection: "tabs", id: "t2" }));

  expect(there).toBe("Gone words");
  await expect(asAnyone(doc, { method: DOWNLOAD, params: { ...MD, part: "t2" } })).resolves.toMatchObject({ error: "InvalidParams", code: "tab_none" });
});

test("[FILES-19] a download larger than a file may be is refused", async () => {
  const doc = await readable({ renderer: rendererOf({ ...PICTURE, data: Buffer.alloc(DOC_CAPABILITY.files.maxFileBytes + 1).toString("base64") }).renderer });

  await expect(asAnyone(doc, { method: DOWNLOAD, params: PDF })).resolves.toMatchObject({ error: "LimitExceeded" });
});

test("[RENDER-26] [REL-22] a reader is told when to try again while too many renders wait", async () => {
  const doc = await readable({ renderer: rendererOf({ kind: "busy", retryAfterMs: 2000 }).renderer });

  await expect(asAnyone(doc, { method: DOWNLOAD, params: PDF })).resolves.toMatchObject({ error: "RateLimited", retryable: true, retryAfterMs: 2000 });
});

test("[REL-22] a limiter can hold back the downloads of a page by those without an account", async () => {
  const held = new Map([[DOWNLOAD, { retryAfterMs: 500 }]]);
  const asked: RateRequest[] = [];
  const limiter: Ports["limiter"] = {
    check: (request) => {
      asked.push(request);
      return Promise.resolve(held.get(request.method));
    },
  };
  const { renderer, jobs } = rendererOf(PICTURE);
  const doc = await readable({ renderer, limiter });

  await expect(asAnyone(doc, { method: DOWNLOAD, params: PDF })).resolves.toMatchObject({ error: "RateLimited", retryAfterMs: 500 });
  expect(asked.at(-1)).toStrictEqual({ principal: { kind: "anonymous" }, method: DOWNLOAD, pageId: PAGE });
  expect(jobs).toStrictEqual([]);
});

test("[RENDER-26] a page that became private while its PDF waited is not printed for a reader", async () => {
  const printer = rendererOf(PICTURE);
  const made: { doc?: DocWorld } = {};
  const renderer: Renderer = {
    ...printer.renderer,
    render: async (begin) => {
      await made.doc?.agent("pages_set_access", { opId: op(3), access: "private" });
      return printer.renderer.render(begin);
    },
  };
  const doc = await readable({ renderer });
  made.doc = doc;

  await expect(asAnyone(doc, { method: DOWNLOAD, params: PDF })).resolves.toMatchObject({ error: "Forbidden" });
  expect(printer.jobs).toStrictEqual([]);
});

test("[RENDER-20] a page in a render downloads nothing, and so starts no render of itself", async () => {
  const { renderer, jobs } = rendererOf(PICTURE);
  const { target, url } = await readable({ renderer });
  const answers = [MD, PDF].map((params) => target.view({ method: DOWNLOAD, params, url, principal: { kind: "render", pageId: PAGE }, requestId: HOST_REQUEST }));

  expect((await Promise.all(answers)).map(outcomeOf)).toMatchObject([{ error: "Forbidden" }, { error: "Forbidden" }]);
  expect(jobs).toStrictEqual([]);
});
