import { NodeSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { type Editor, MAX_UPDATE_BYTES, press, removeFirst, told, typeLast } from "../support/doc-editor.ts";
import { opened, read, saved } from "../support/doc-saves.ts";
import { fence } from "../support/documents.ts";
import { writtenAs } from "../support/prose-live.ts";

const CHART = `{"mark": "bar", "x": "a", "y": ["b"]}\n\na,b\n${Array.from({ length: 400 }, (_each, at) => `${"w".repeat(100)}${String(at)},${String(at)}`).join("\n")}`;

const moved = ({ view }: Editor): void => {
  const { tr, doc } = view.state;
  tr.insert(doc.content.size, doc.child(0));
  view.dispatch(tr.delete(0, doc.child(0).nodeSize));
};

test("[LIVE-12] [LIVE-18] a chart with more data than the Store takes at once is moved by several saves that fit", async () => {
  const page = opened(writtenAs(`${fence("chart", CHART)}\n\nafter`));
  moved(page.editor);
  const { saves, fit } = await saved(page);

  expect([fit, saves > 1, told(page.editor)]).toStrictEqual([true, true, ""]);
  expect(read(page.store).replaceAll(/\n+/gu, "\n")).toBe(`\nafter\n${fence("chart", CHART)}`.replaceAll(/\n+/gu, "\n"));
});

test("[LIVE-12] [LIVE-18] a chart with more data than the Store takes at once is removed, and brought back by several saves that fit", async () => {
  const page = opened(writtenAs(`${fence("chart", CHART)}\n\nafter`));
  const start = read(page.store);
  removeFirst(page.editor);
  const done = await saved(page);
  const after = read(page.store);
  press(page.editor, "Ctrl-z");
  const undone = await saved(page);

  expect([done.fit, undone.fit]).toStrictEqual([true, true]);
  expect(Math.max(done.saves, undone.saves)).toBeGreaterThan(1);
  expect(after).not.toBe(start);
  expect(page.editor.view.state.doc.children.map(({ textContent }) => textContent.slice(0, 20))).toStrictEqual([CHART.slice(0, 20), "after"]);
  expect(read(page.store)).toBe(start);
  expect(told(page.editor)).toBe("");
});

const LONG = "w".repeat(MAX_UPDATE_BYTES);

const captioned = ({ view }: Editor): void => {
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 0)).setNodeAttribute(0, "caption", LONG));
};

const placed = ({ view }: Editor): void => {
  view.dispatch(view.state.tr.insert(0, view.state.schema.node("picture", { file: "dot-png", alt: LONG })));
};

test.each([["a caption", captioned], ["a picture with alt text", placed]])("[LIVE-18] %s that is more than the Store takes at once is not written, the person is told, and goes on writing", async (_, act) => {
  const page = opened(writtenAs('![A dot](file:dot-png "One")\n\nafter'));
  const start = read(page.store);
  act(page.editor);
  const notice = told(page.editor);
  typeLast(page.editor);

  expect(await saved(page)).toStrictEqual({ notices: [], saves: 1, fit: true });
  expect(notice).toMatch(/too large/u);
  expect(read(page.store)).toBe(start.replace("after", "afterz"));
  expect(told(page.editor)).toBe("");
});
