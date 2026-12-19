import { expect, test } from "vitest";
import { commentOnFirst } from "../support/body.ts";
import { caretAfter } from "../support/doc-caret.ts";
import { type Editor, others, removeFirst, type Sources } from "../support/doc-editor.ts";
import { editingMarkdown } from "../support/doc-tables.ts";
import { hostThreads } from "../support/host-threads.ts";
import { fence } from "../support/markdown.ts";
import { suggestedBy } from "../support/suggesting.ts";
import { notingUncaught } from "../support/uncaught.ts";
import { settled } from "../support/worked-in.ts";

const DRAWING = '<svg viewBox="0 0 100 40"><text id="title" x="10" y="25">Start</text></svg>';

/** An editor of the drawing, once it is drawn. */
const drawing = async (threads?: Sources["threads"]): Promise<Editor> => {
  const editor = editingMarkdown(`${fence("svg", DRAWING)}\n\nAfter`, threads === undefined ? {} : { threads });
  caretAfter(editor, "After");
  await settled();
  return editor;
};

const pressed = (target: Element | null | undefined, type: "click" | "dblclick"): void => {
  target?.dispatchEvent(new MouseEvent(type, { bubbles: true }));
};

const labelOf = ({ element }: Editor): Element | null => element.querySelector(".drawn svg text.label");

/** Clicks the label of the drawing and types words in place of it. */
const relabeled = (editor: Editor, words: string): void => {
  pressed(labelOf(editor), "click");
  const field = editor.element.querySelector(".label-editor");
  if (!(field instanceof HTMLInputElement)) throw new TypeError("No label opened.");
  field.value = words;
  field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
};

test("[DOC-50] [DOC-67] a person who rewords a label of a drawing keeps the letters that someone suggests before it and right after it", async () => {
  const editor = await drawing();
  suggestedBy(editor, ["Ben", (edit) => edit.insert(1 + DRAWING.indexOf("</text>"), edit.doc.type.schema.text("X")).insert(1 + DRAWING.indexOf("<text"), edit.doc.type.schema.text(" "))]);
  await settled();
  relabeled(editor, "Go");

  expect(editor.view.state.doc.child(0).textContent).toBe(DRAWING.replace("<text", " <text").replace("Start<", "GoX<"));
});

test("[DOC-50] a double click on a label of a drawing does not open its source", async () => {
  const editor = await drawing();
  pressed(labelOf(editor), "dblclick");

  expect(editor.element.querySelectorAll("pre.editing")).toHaveLength(0);
});

test("[DOC-57] [VIEW-12] a drawing with a thread that someone removed does nothing when it is clicked", async () => {
  const uncaught: unknown[] = [];
  notingUncaught(uncaught);
  const host = hostThreads();
  const editor = await drawing(host.threads);
  others(editor, (body) => { commentOnFirst(body, "t1"); });
  host.tell({ open: ["t1"] });
  const drawn = editor.element.querySelector(".drawn");
  removeFirst(editor);
  const caret = editor.view.state.selection.from;
  pressed(drawn, "click");
  pressed(drawn, "dblclick");

  expect([uncaught, editor.view.state.selection.from]).toStrictEqual([[], caret]);
});
