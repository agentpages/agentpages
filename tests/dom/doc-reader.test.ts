import type { Fault, Files } from "@agentpages/client";
import type { Failure } from "@agentpages/protocol";
import { expect, test, vi } from "vitest";
import { writeIn } from "../support/body.ts";
import { box, type Editor, mounted, others, page, press, reset, told } from "../support/doc-editor.ts";

const BUSY: Failure = { error: "RateLimited", message: "Too many renders wait. Wait 2000 ms.", retryable: true, retryAfterMs: 2000, requestId: "r" };

const refused = (): Promise<{ ok: false; fault: Fault }> => Promise.resolve({ ok: false, fault: { kind: "failure", failure: BUSY } });

/** The files of a page whose Store refuses everything, and what was downloaded. */
const refusing = (): { files: Files; downloads: unknown[] } => {
  const downloads: unknown[] = [];
  const download: Files["download"] = (asked) => {
    downloads.push(asked);
    return refused();
  };
  return { downloads, files: { put: refused, get: refused, list: refused, delete: refused, export: refused, import: refused, download } };
};

/** The labels of the buttons of the menu of a page that a person sees. */
const offered = (editor: Editor): (string | null)[] => {
  editor.element.querySelector<HTMLElement>(".look-button:not([hidden])")?.click();
  return [...editor.element.querySelectorAll(".look button")].filter((button) => button.closest("[hidden]") === null).map((button) => button.getAttribute("aria-label"));
};

/** The editor of a page for someone who may only read it, or who may write. */
const reader = (files: { files?: Files } = {}, access: "read" | "write" = "read"): Editor => {
  const editor = mounted(access, files);
  others(editor, (body) => { writeIn(body, ["a1", "a"]); });
  reset(editor);
  return editor;
};

test("[EXT-10] someone who may only read a page cannot type from the start, and nothing is sent or said", () => {
  const editor = reader();
  press(editor, "Enter");
  editor.view.dispatch(editor.view.state.tr.insertText("!", 1));
  editor.flush();

  expect([box(editor).getAttribute("contenteditable"), editor.sent, told(editor)]).toStrictEqual(["false", [], ""]);
});

test("[DOC-87] [DOC-88] the menu of a page offers a reader the downloads alone, and nothing where the page has no files", () => {
  const { files } = refusing();
  const [reads, writes, without] = [reader({ files }), reader({ files }, "write"), reader()].map(offered);

  expect(reads).toStrictEqual(["Download Markdown", "Download Word", "Download PDF"]);
  expect(writes).toStrictEqual(expect.arrayContaining(["Serif", "Wide", "Download PDF", "Import Word"]));
  expect(without).toStrictEqual([]);
});

test("[DOC-88] [RENDER-26] a reader whose PDF has to wait is told so", async () => {
  const { files, downloads } = refusing();
  const editor = reader({ files });
  offered(editor);
  editor.element.querySelector<HTMLElement>('[aria-label="Download PDF"]')?.click();

  await vi.waitFor(() => { expect(editor.element.querySelector(".toast")?.textContent).toBe(BUSY.message); });
  expect(downloads).toStrictEqual([{ format: "pdf", part: "main" }]);
});

test("[EXT-10] someone who may only read a page sees what others write", () => {
  const editor = reader();
  others(editor, (body) => { writeIn(body, ["b1", "b"]); });

  expect(page(editor).map((line) => line.replaceAll("|", ""))).toStrictEqual(["a", "b"]);
});

test("[EXT-10] someone who may only read a page is told that they are offline, not that anything will be saved", () => {
  const { follower, ...editor } = reader();
  const said = [false, true].map((current) => {
    follower().current(current);
    return told({ follower, ...editor });
  });

  expect(said).toStrictEqual(["Offline", ""]);
});
