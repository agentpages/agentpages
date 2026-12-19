import { proposed, schema } from "@agentpages/prose";
import { NodeSelection, TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { commentIn, writeEdit } from "../support/body.ts";
import { caretAfter, click, posOf } from "../support/doc-caret.ts";
import { answered, editing, type Editor, mounted, others, press, reset, type } from "../support/doc-editor.ts";
import { editingMarkdown } from "../support/doc-tables.ts";
import { hostThreads } from "../support/host-threads.ts";
import { counting } from "../support/prose.ts";
import { docOf } from "../support/suggested.ts";

/** The buttons of the page that are not hidden, by their labels. */
const shown = ({ element }: Editor, label: string): HTMLButtonElement[] =>
  [...element.ownerDocument.querySelectorAll("button")].filter((button) => button.getAttribute("aria-label") === label && button.closest("[hidden]") === null);

const chooseBlock = (editor: Editor): void => {
  editor.view.dispatch(editor.view.state.tr.setSelection(NodeSelection.create(editor.view.state.doc, 0)));
};

const chooseWords = (editor: Editor, words: string): void => {
  const from = posOf(editor, words);
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, from, from + words.length)));
};

test("[VIEW-11] commenting saves what was typed first, and tells the host once, when it is saved", async () => {
  const host = hostThreads();
  const editor = editing(["We ship|"], { threads: host.threads });
  host.tell({ open: [] });
  editor.answering(false);
  await type(editor, " soon");
  chooseBlock(editor);
  const before = editor.sent.length;
  press(editor, "Ctrl-Alt-m");
  expect([editor.sent.length - before, host.composed]).toStrictEqual([1, []]);
  editor.answering(true);
  await answered(editor);
  await type(editor, "!");
  editor.flush();
  await answered(editor);
  expect(host.composed).toMatchObject([{ quote: "We ship soon" }]);
});

test("[VIEW-10] threads the host told of before the document opened are shown once it does", () => {
  const host = hostThreads();
  const editor = mounted({ threads: host.threads });
  host.tell({ open: ["t1"], selected: "t1" });
  others(editor, (body) => {
    body.insert(0, "We ship on Friday\n");
    commentIn(body, ["t1", 12, 18]);
  });
  reset(editor);
  expect([...editor.element.querySelectorAll(".thread")].map((span) => [span.textContent, span.className])).toStrictEqual([["Friday", "thread chosen"]]);
  expect([...editor.element.querySelectorAll<HTMLElement>("[data-thread]")].map(({ dataset }) => dataset.thread)).toStrictEqual(["t1"]);
});

test("[VIEW-10] an editor that is closed hears no more of the threads", () => {
  const stopped: string[] = [];
  const host = hostThreads();
  const editor = editing(["We ship"], { threads: { ...host.threads, watch: () => () => { stopped.push("stopped"); } } });
  editor.close();
  expect(stopped).toStrictEqual(["stopped"]);
});

test("[VIEW-10] [VIEW-11] the button to comment shows on chosen words once the host shows threads", async () => {
  const host = hostThreads();
  const editor = editing(["We ship on Friday"], { threads: host.threads });
  chooseWords(editor, "Friday");
  const before = shown(editor, "Comment").length;
  host.tell({ open: [] });
  chooseWords(editor, "ship");
  expect([before, shown(editor, "Comment").length]).toStrictEqual([0, 1]);
  click(editor, "Comment");
  await answered(editor);
  expect(host.composed).toMatchObject([{ quote: "ship" }]);
});

test("[VIEW-11] the button to comment has its icon and its keys, and hides on words in two blocks", () => {
  const host = hostThreads();
  const editor = editing(["We ship", "on Friday"], { threads: host.threads });
  host.tell({ open: [] });
  chooseWords(editor, "ship");
  const [button] = shown(editor, "Comment");
  const { from } = editor.view.state.selection;
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, from, posOf(editor, "Friday"))));
  expect([button?.querySelector("path")?.getAttribute("d"), button?.title, shown(editor, "Comment")]).toStrictEqual(["M4 4h12v9H9l-4 3v-3H4z", expect.stringMatching(/^Comment \(.+M\)$/u), []]);
});

test("[VIEW-10] neither a cell nor a block can be commented on before the host shows threads", () => {
  const host = hostThreads();
  const editor = editingMarkdown("| a | b |\n|---|---|\n| c | d |", { threads: host.threads });
  caretAfter(editor, "d");
  click(editor, "Row menu");
  const cell = shown(editor, "Comment on the cell").length;
  chooseBlock(editor);
  press(editor, "Ctrl-/");
  expect([cell, shown(editor, "Comment on the block").length]).toStrictEqual([0, 0]);
});

test("[VIEW-11] an editor of a host that shows no threads offers no comment on a block", () => {
  const editor = editing(["We ship"]);
  chooseBlock(editor);
  press(editor, "Ctrl-/");
  expect(shown(editor, "Comment on the block")).toStrictEqual([]);
});

test.each([
  [{ id: "agent" }, "The agent"],
  [{ id: "v-ann", name: "Ann" }, "Ann"],
  [{ id: "v-ben" }, "Someone"],
])("[DOC-67] a suggestion by %j says it is by %s", (by, title) => {
  const editor = editing(["We ship"]);
  others(editor, (body) => { writeEdit(body, proposed(docOf(body).insert(8, schema.text(" soon")), { by: { s: "sssss", ...by }, random: counting() }).edit); });
  expect([...editor.element.querySelectorAll<HTMLElement>("ins")].map((ins) => [ins.title, ins.dataset.s])).toStrictEqual([[title, "sssss"]]);
});

test.each([
  ["is not signed in", { ok: true as const, value: null }],
  ["cannot be told who they are", { ok: false as const, fault: { kind: "closed" as const } }],
])("[DOC-67] a person who %s cannot suggest", async (_, got) => {
  const editor = editing(["We ship"], { identity: { get: () => Promise.resolve(got) } });
  click(editor, "Suggesting");
  await answered(editor);
  const toggle = [...editor.element.querySelectorAll("button")].find(({ textContent }) => textContent === "Suggesting");
  expect([toggle?.disabled, toggle?.title]).toStrictEqual([true, "Sign in to suggest"]);
});
