import { NodeSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { commentOnFirst } from "../support/body.ts";
import { caretAfter, click } from "../support/doc-caret.ts";
import { answered, type Editor, others, press, type } from "../support/doc-editor.ts";
import { editingMarkdown } from "../support/doc-tables.ts";
import { hostThreads } from "../support/host-threads.ts";
import { fence } from "../support/markdown.ts";
import { suggestedBy, suggesting } from "../support/suggesting.ts";
import { settled } from "../support/worked-in.ts";

const CHART = fence("chart", '{"mark": "bar", "x": "Month", "y": ["Sales"], "title": "Sales by month"}\n\nMonth,Sales\nMay,3');

/** What the marks of the chart of an editor say. */
const marksIn = ({ element }: Editor): string[] => [...element.querySelectorAll(".chart .mark > title")].map(({ textContent }) => textContent);

test.each([
  ["a picture by its caption", '![A dot](file:dot "The dot")', "The dot"],
  ["a chart by its title", CHART, "Sales by month"],
  ["a formula by its source", fence("latex", "x^2"), "x^2"],
  ["a block without words by nothing", "::toc", ""],
])("[DOC-57] [VIEW-11] [PROSE-41] a person comments on a whole block from its menu, and the host is told of %s", async (...[, markdown, quote]) => {
  const host = hostThreads();
  const editor: Editor = editingMarkdown(markdown, { threads: host.threads });
  host.tell({ open: [] });
  editor.view.dispatch(editor.view.state.tr.setSelection(NodeSelection.create(editor.view.state.doc, 0)));
  press(editor, "Ctrl-/");
  const icon = [...editor.element.ownerDocument.querySelectorAll("button[aria-label='Comment on the block'] path")].map((path) => path.getAttribute("d"));
  click(editor, "Comment on the block");
  await answered(editor);

  expect(icon).toStrictEqual(["M4 4h12v9H9l-4 3v-3H4z"]);
  expect(host.composed).toMatchObject([{ quote, anchor: { chars: [expect.any(String), expect.any(String)] } }]);
});

test("[DOC-48] [DOC-67] a chart is drawn as it stands while a person suggests another number, and anew once that is accepted", async () => {
  const editor = await suggesting(CHART);
  await settled();
  const before = marksIn(editor);
  caretAfter(editor, "May,3");
  await type(editor, "5");
  await settled();
  const proposed = marksIn(editor);
  click(editor, "Accept all");
  await settled();

  expect(before).toStrictEqual([expect.stringMatching(/\b3$/u)]);
  expect(proposed).toStrictEqual(before);
  expect(marksIn(editor)).toStrictEqual([expect.stringMatching(/\b35$/u)]);
});

test("[DOC-57] [VIEW-12] a click on a chart with a thread chooses the thread, and a double click opens its source", async () => {
  const host = hostThreads();
  const editor = editingMarkdown(CHART, { threads: host.threads });
  others(editor, (body) => { commentOnFirst(body, "t1"); });
  host.tell({ open: ["t1"] });
  await settled();
  const drawn = editor.element.querySelector(".chart");
  drawn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const clicked = editor.element.querySelectorAll("pre.editing").length;
  drawn?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));

  expect(host.selected).toStrictEqual(["t1"]);
  expect([clicked, editor.element.querySelectorAll("pre.editing").length]).toStrictEqual([0, 1]);
});

test("[DOC-48] a click on a chart without a thread opens its source", async () => {
  const editor = editingMarkdown(CHART);
  await settled();
  editor.element.querySelector(".chart")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));

  expect(editor.element.querySelectorAll("pre.editing")).toHaveLength(1);
});

test("[DOC-67] a table that another person suggests deleting is shown so, and plainly again once that is rejected", async () => {
  const editor = await suggesting("Before\n\n| a | b |\n|---|---|\n| c | d |");
  suggestedBy(editor, ["Ben", (edit) => edit.delete(edit.doc.child(0).nodeSize, edit.doc.content.size)]);
  await settled();
  const shown = editor.element.querySelector<HTMLElement>(".table")?.dataset.proposed;
  click(editor, "Reject all");
  await settled();

  expect([shown, editor.element.querySelector<HTMLElement>(".table")?.dataset.proposed]).toStrictEqual(["del", undefined]);
});

test("[DOC-57] [VIEW-11] a person comments on the whole block of the caret from its menu", async () => {
  const host = hostThreads();
  const editor = editingMarkdown("We ship\n\nOn Friday", { threads: host.threads });
  host.tell({ open: [] });
  caretAfter(editor, "ship");
  press(editor, "Ctrl-/");
  click(editor, "Comment on the block");
  await answered(editor);

  expect(host.composed).toMatchObject([{ quote: "We ship" }]);
});
