import { expect, test } from "vitest";
import { DOC_CAPABILITY, type DocWorld, docWorld } from "./support/doc-world.ts";
import { type FakeRenderer, PICTURE, rendererOf } from "./support/renderer.ts";
import { op, PAGE } from "./support/store.ts";

const PDF = { fileId: "plan", name: "Plan.pdf", format: "pdf" };

const BUDGET = { op: "put", collection: "tabs", id: "t2", data: { name: "Budget", order: 1 } };

/** A document with a second tab, in a Store that prints. */
const printing = async (answer: Parameters<typeof rendererOf>[0] = PICTURE): Promise<{ doc: DocWorld; jobs: FakeRenderer["jobs"] }> => {
  const { renderer, jobs } = rendererOf(answer);
  const doc = await docWorld({ renderer });
  await doc.agent("state_commit", { opId: op(1), scope: "page", ops: [BUDGET] });
  return { doc, jobs };
};

test("[RENDER-25] [DOC-88] an agent and a person export a tab as a PDF, which is a file of the page", async () => {
  const { doc, jobs } = await printing();
  const byAgent = await doc.agent("pages_export", { opId: op(2), ...PDF, part: "t2" });
  const byPerson = await doc.viewer("ann", { method: "agentpages/pages/export", params: { opId: op(3), ...PDF, fileId: "hers", part: "t2" } });

  expect(byAgent).toMatchObject({ file: { id: "plan", name: "Plan.pdf", mimeType: "application/pdf", size: 3 }, losses: [] });
  expect(byPerson).toMatchObject({ file: { id: "hers", mimeType: "application/pdf" }, losses: [] });
  await expect(doc.agent("files_get", { id: "plan" })).resolves.toMatchObject({ blob: PICTURE.data });
  expect(jobs).toMatchObject([1, 2].map(() => ({ pageId: PAGE, version: 1, viewport: { width: 1280, height: 800 }, theme: "light", part: "t2", print: "page" })));
});

test("[RENDER-25] an export to PDF says when the page was still loading", async () => {
  const { doc } = await printing({ ...PICTURE, settled: false });

  await expect(doc.agent("pages_export", { opId: op(2), ...PDF })).resolves.toMatchObject({ losses: ["The page was still loading when it was printed."] });
});

test("[FILES-15] a repeat of an export to PDF gets the first file again and prints nothing", async () => {
  const { doc, jobs } = await printing();
  const first = await doc.agent("pages_export", { opId: op(2), ...PDF });

  await expect(doc.agent("pages_export", { opId: op(2), ...PDF })).resolves.toStrictEqual(first);
  await expect(doc.agent("pages_export", { opId: op(2), ...PDF, name: "Other.pdf" })).resolves.toMatchObject({ error: "InvalidParams" });
  expect(jobs).toHaveLength(1);
});

test("[FILES-15] a PDF of a tab that does not exist, and one larger than a file may be, are refused and leave no file", async () => {
  const { doc, jobs } = await printing({ ...PICTURE, data: Buffer.alloc(DOC_CAPABILITY.files.maxFileBytes + 1).toString("base64") });

  await expect(doc.agent("pages_export", { opId: op(2), ...PDF, part: "gone" })).resolves.toMatchObject({ error: "InvalidParams", message: expect.stringContaining("gone") as unknown });
  expect(jobs).toHaveLength(0);
  await expect(doc.agent("pages_export", { opId: op(3), ...PDF })).resolves.toMatchObject({ error: "LimitExceeded" });
  await expect(doc.agent("files_list", {})).resolves.toStrictEqual({ files: [] });
});
