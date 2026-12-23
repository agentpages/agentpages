import { expect, test } from "vitest";
import { answered, type Editor, editing, press } from "../support/doc-editor.ts";
import { cellsBetween, editingMarkdown } from "../support/doc-tables.ts";
import { hostThreads } from "../support/host-threads.ts";

/** What the host is asked to comment on after a person presses the keys to comment. */
const composedIn = async (open: (threads: ReturnType<typeof hostThreads>["threads"]) => Editor, choose: (editor: Editor) => void = () => {}): Promise<unknown[]> => {
  const host = hostThreads();
  const editor = open(host.threads);
  host.tell({ open: [] });
  choose(editor);
  press(editor, "Ctrl-Alt-m");
  await answered(editor);
  return host.composed.map(({ quote }) => quote);
};

test.each([
  ["words of two blocks", ["We |ship", "on| Friday"]],
  ["spaces alone", ["We| |ship"]],
])("[VIEW-11] a person cannot comment on %s", async (...[, written]) => {
  expect(await composedIn((threads) => editing(written, { threads }))).toStrictEqual([]);
});

test("[VIEW-11] the quote of a thread is at most 1024 letters of what it is on", async () => {
  const quotes = await composedIn((threads) => editing([`|${"a".repeat(1500)}|`], { threads }));

  expect(quotes).toStrictEqual(["a".repeat(1024)]);
});

test.each([
  ["a row", ["a", "b"]],
  ["a column", ["b", "d"]],
] as const)("[DOC-58] [VIEW-11] a person cannot comment on cells of %s at once", async (...[, ends]) => {
  const quotes = await composedIn((threads) => editingMarkdown("| a | b |\n|---|---|\n| c | d |", { threads }), (editor) => { cellsBetween(editor, [...ends]); });

  expect(quotes).toStrictEqual([]);
});
