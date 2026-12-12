import { expect, test } from "vitest";
import { writeIn } from "../support/body.ts";
import { box, type Editor, mounted, others, page, press, reset, told } from "../support/doc-editor.ts";

/** The editor of a page for someone who may only read it. */
const reader = (): Editor => {
  const editor = mounted("read");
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
