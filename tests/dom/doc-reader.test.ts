import { expect, test } from "vitest";
import { box, type Editor, mounted, page, press, told } from "../support/doc-editor.ts";
import { A, B, list, read, saving, typeIn, write } from "../support/doc-session.ts";

/** The editor of a page for someone who may only read it. */
const reader = (): Editor => {
  const editor = mounted({}, "read");
  read(editor, [A]);
  return editor;
};

test("[EXT-10] someone who may only read a page cannot type from the start, and nothing is sent or said", () => {
  const editor = reader();
  press(editor, "Enter");
  typeIn(editor, ["a", "!"]);
  const sent = saving(editor);

  expect([box(editor).getAttribute("contenteditable"), page(editor), sent, told(editor)]).toStrictEqual(["false", ["a|"], [], ""]);
});

test("[EXT-10] someone who may only read a page sees what others write", () => {
  const editor = reader();
  write(editor, B);

  expect(page(editor)).toStrictEqual(["a|", "b"]);
});

test("[EXT-10] someone who may only read a page is told that they are offline, not that anything will be saved", () => {
  const editor = reader();
  editor.follower().current(false);
  const offline = told(editor);
  list(editor);

  expect([offline, told(editor)]).toStrictEqual(["Offline", ""]);
});
