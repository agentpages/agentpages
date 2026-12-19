import type { Files } from "@agentpages/client";
import { toBase64,TOOL_SCHEMAS } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { type Connected, connected, rateLimited } from "./support/client.ts";
import type { DocWorld } from "./support/doc-world.ts";
import { asAnyone, DOCX, DOWNLOAD, insert, MD, PDF, readable } from "./support/downloads.ts";
import { settle } from "./support/host.ts";
import { type HeldRenderer, heldRenderer, PICTURE } from "./support/renderer.ts";
import { call, inTurn, op, PAGE, publishing, resultOf, uuid } from "./support/store.ts";

const RETRY_AFTER_MS = 3000;

const TYPED = { kind: "type", typeId: "doc" };

const LIMITED = { error: "RateLimited", retryable: true, retryAfterMs: RETRY_AFTER_MS };

const PRINTED = { blob: PICTURE.data, mimeType: "application/pdf", losses: [] };

/** A readable document in a Store whose renders take until a test ends them. */
const withHeld = async (): Promise<HeldRenderer & { doc: DocWorld }> => {
  const held = heldRenderer();
  return { ...held, doc: await readable({ renderer: held.renderer }) };
};

const render = ({ agent }: DocWorld): Promise<unknown> => agent("pages_render", {});

const download = (doc: DocWorld, params: unknown): Promise<unknown> => asAnyone(doc, { method: DOWNLOAD, params });

/** Publishes another document that anyone with its link may read, and returns the link. */
const another = async (doc: DocWorld, page: number): Promise<string> => {
  const pageId = uuid(page);
  await doc.agent("pages_publish", { ...publishing({ page, baseVersion: 0, op: 50 + page }), content: TYPED });
  return resultOf(TOOL_SCHEMAS.pages_set_access.result, await call(doc.target, ["pages_set_access", { opId: op(60 + page), pageId, access: "link-read" }])).url;
};

/** Asks for something that waits until a render of the page has ended. */
const behindRender = async (doc: DocWorld, ask: () => Promise<unknown>): Promise<{ waiting: Promise<unknown> }> => {
  void render(doc);
  await settle();
  const waiting = ask();
  await settle();
  return { waiting };
};

test("[RENDER-26] [REL-22] a page has one download in the queue, and its owner renders it while its readers try for more", async () => {
  const { doc, jobs, finish } = await withHeld();
  const first = download(doc, PDF);
  const others = await Promise.all(Array.from({ length: 8 }, (_, at) => download(doc, [PDF, MD, DOCX][at % 3])));
  const rendered = render(doc);
  await settle();
  await inTurn([1, 2], finish);

  const refusal = { ...LIMITED, message: "Another download of this page is being made now. Wait 3000 ms, then repeat the same call." };

  expect(others).toMatchObject(others.map(() => refusal));
  await expect(first).resolves.toStrictEqual(PRINTED);
  await expect(rendered).resolves.toMatchObject({ version: 1 });
  expect(jobs).toHaveLength(2);
  await expect(download(doc, MD)).resolves.toMatchObject({ mimeType: "text/markdown" });
});

test("[RENDER-26] downloads of many pages leave the last places to renders and to exports as PDF", async () => {
  const { doc, jobs, finish } = await withHeld();
  const others = await inTurn([2, 3, 4], (page) => another(doc, page));
  const downloads = [doc.url, ...others].map((url) => asAnyone({ target: doc.target, url }, { method: DOWNLOAD, params: PDF }));
  await settle();
  const kept = [render(doc), doc.agent("pages_export", { opId: op(3), fileId: "x", name: "x.pdf", ...PDF })];
  await settle();
  const beyond = await render(doc);
  await inTurn([1, 2, 3, 4, 5], finish);

  await expect(downloads[3]).resolves.toMatchObject({ ...LIMITED, message: "Too many files are being made now. Wait 3000 ms, then repeat the same call." });
  await expect(Promise.all(downloads.slice(0, 3))).resolves.toStrictEqual([PRINTED, PRINTED, PRINTED]);
  await expect(Promise.all(kept)).resolves.toMatchObject([{ version: 1 }, { file: { id: "x" } }]);
  expect(beyond).toMatchObject(LIMITED);
  expect(jobs.map(({ pageId }) => pageId)).toStrictEqual([PAGE, uuid(2), uuid(3), PAGE, PAGE]);
});

test.each([MD, DOCX, PDF])("[RENDER-26] a download as $format waits for its turn", async (params) => {
  const { doc, finish } = await withHeld();
  const answered: unknown[] = [];
  const { waiting } = await behindRender(doc, () => download(doc, params));
  void waiting.then((file) => answered.push(file));
  await settle();
  const early = [...answered];
  await inTurn([1, 2], finish);

  expect(early).toStrictEqual([]);
  await expect(waiting).resolves.toMatchObject({ losses: expect.any(Array) as unknown });
});

test.each([MD, DOCX, PDF])("[FILES-19] [RENDER-26] a page that became private while its $format waited is not given to a reader", async (params) => {
  const { doc, jobs, finish } = await withHeld();
  const { waiting } = await behindRender(doc, () => download(doc, params));
  await doc.agent("pages_set_access", { opId: op(3), access: "private" });
  await finish();

  await expect(waiting).resolves.toMatchObject({ error: "Forbidden" });
  expect(jobs).toHaveLength(1);
});

test("[FILES-19] [RENDER-26] a download that waited is of the page as it is when its turn comes", async () => {
  const { doc, finish } = await withHeld();
  const { waiting } = await behindRender(doc, () => download(doc, MD));
  await doc.agent("doc_edit", insert(3, "Or later"));
  await finish();

  await expect(waiting).resolves.toMatchObject({ blob: toBase64(new TextEncoder().encode("We ship on Friday\n\nOr later")) });
});

test("[FILES-19] [RENDER-25] [RENDER-26] a page that was republished while its PDF waited is printed at its new version, for a reader and for its owner", async () => {
  const { doc, jobs, finish } = await withHeld();
  const { waiting } = await behindRender(doc, () => Promise.all([download(doc, PDF), doc.agent("pages_export", { opId: op(3), fileId: "x", name: "x.pdf", ...PDF })]));
  await doc.agent("pages_publish", { ...publishing({ page: 1, baseVersion: 1, op: 4 }), content: TYPED });
  await inTurn([1, 2, 3], finish);
  await waiting;

  expect(jobs.map(({ version, print }) => [version, print])).toStrictEqual([[1, undefined], [2, "page"], [2, "page"]]);
});

const downloadIn = ({ client: { files } }: Connected): ReturnType<Files["download"]> => {
  if (files === undefined) throw new Error("The client has no files.");
  return files.download(PDF);
};

/** Sends the next request of a view to the Store, and resolves with what carries the answer back. */
const passing = async ({ host }: Connected, doc: DocWorld): Promise<() => Promise<unknown>> => {
  const request = await host.next();
  const answer = download(doc, request.params);
  await settle();
  return async () => {
    const file = await answer;
    await host.reply(request, { result: file });
    return file;
  };
};

test("[RENDER-26] [REL-12] two readers who download a page at once both get the file, the second by asking again", async () => {
  const { doc, finish } = await withHeld();
  const [ann, ben] = [await connected(), await connected()];
  const files = Promise.all([ann, ben].map(downloadIn));
  const first = await passing(ann, doc);
  const refused = await ben.host.next();
  expect(await download(doc, refused.params)).toMatchObject(LIMITED);
  await finish();
  await first();
  await ben.host.reply(refused, { error: rateLimited(RETRY_AFTER_MS) });
  await ben.host.unread();
  ben.timers.advance(RETRY_AFTER_MS - 1);
  expect(await ben.host.unread()).toStrictEqual([]);
  ben.timers.advance(500);
  const second = await passing(ben, doc);
  await finish();
  await second();

  await expect(files).resolves.toMatchObject([1, 2].map(() => ({ ok: true, value: { mimeType: "application/pdf" } })));
});
