import type { Ports, RateRequest } from "@agentpages/server";
import { expect, test } from "vitest";
import { DOC_CAPABILITY, docWorld, outcomeOf } from "./support/doc-world.ts";
import { asAnyone, committing, DOCX, DOWNLOAD, downloaded, insert, MD, partsOf, PDF, readable, textOf } from "./support/downloads.ts";
import { PICTURE, rendererOf } from "./support/renderer.ts";
import { HOST_REQUEST, op, PAGE, saved, START, viewerId } from "./support/store.ts";

test("[FILES-18] [FILES-19] [ACCESS-5] [DOC-87] [DOC-88] a reader without an account gets each format, and the Store holds what it held", async () => {
  const doc = await readable({ renderer: rendererOf(PICTURE).renderer });
  const before = await saved(doc.target.storage);
  const [markdown, word, pdf] = [await downloaded(doc, MD), await downloaded(doc, DOCX), await downloaded(doc, PDF)];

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
  const files = [textOf(await downloaded(doc, MD)), await partsOf(await downloaded(doc, DOCX))].join("\n");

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

test("[FILES-20] a mention is the name that the viewer who downloads sees: the owner's too, their own, or someone's", async () => {
  const doc = await docWorld();
  const owner = viewerId({ subject: "alice", pageId: PAGE });
  const people = (opNumber: number, change: Record<string, unknown>): Promise<unknown> =>
    doc.viewer("alice", { method: "agentpages/state/commit", params: committing(opNumber, { op: "put", collection: "people", ...change }) });
  await doc.agent("doc_edit", insert(1, "Ask :mention[me] first"));
  const unnamed = textOf(await downloaded(doc, MD));
  const own = await doc.viewer("alice", { method: DOWNLOAD, params: MD });
  await people(2, { id: owner, data: { name: "Alice Owner" } });
  const [named, word] = [textOf(await downloaded(doc, MD)), await partsOf(await downloaded(doc, DOCX))];

  expect([unnamed, named]).toStrictEqual(["Ask @someone first", "Ask @Alice Owner first"]);
  expect(own).toMatchObject({ blob: Buffer.from("Ask @alice first").toString("base64") });
  expect(word).toContain("@Alice Owner");
});

const DAY_MS = 86_400_000;

const timesOf = (parts: string): string[] => [...parts.matchAll(/<dcterms:\w+ [^>]*>([^<]*)</gu)].map(([, time = ""]) => time);

test("[FILES-16] a page gives the same Word file until its text changes, whose times are when it last did", async () => {
  const doc = await docWorld();
  await doc.agent("doc_edit", insert(1, "See [one](https://one.test) and [two](https://two.test).[^n]\n\n[^n]: And [three](https://three.test)."));
  const first = await downloaded(doc, DOCX);
  doc.target.driver.advance(DAY_MS);
  const later = await downloaded(doc, DOCX);
  await doc.agent("doc_edit", insert(2, "More"));
  const changed = await downloaded(doc, DOCX);

  expect(later).toStrictEqual(first);
  expect([timesOf(await partsOf(first)), timesOf(await partsOf(changed))]).toStrictEqual([START, START + DAY_MS].map((time) => Array.from({ length: 2 }, () => new Date(time).toISOString())));
});

test.each(["", "a/b", "../main", "a".repeat(129)])("[COMMON-1] a download or an export of a part that is no id is refused: %j", async (part) => {
  const doc = await docWorld();
  const answers = [await asAnyone(doc, { method: DOWNLOAD, params: { ...MD, part } }), await doc.agent("pages_export", { opId: op(1), fileId: "x", name: "x.md", ...MD, part })];

  expect(answers).toMatchObject(answers.map(() => ({ error: "InvalidParams", message: expect.stringContaining("part") as unknown })));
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

test("[RENDER-20] a page in a render downloads nothing, and so starts no render of itself", async () => {
  const { renderer, jobs } = rendererOf(PICTURE);
  const { target, url } = await readable({ renderer });
  const answers = [MD, PDF].map((params) => target.view({ method: DOWNLOAD, params, url, principal: { kind: "render", pageId: PAGE }, requestId: HOST_REQUEST }));

  expect((await Promise.all(answers)).map(outcomeOf)).toMatchObject([{ error: "Forbidden" }, { error: "Forbidden" }]);
  expect(jobs).toStrictEqual([]);
});
