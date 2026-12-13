import { expect, test } from "vitest";
import { textAt } from "../support/body.ts";
import { answered, box, editing, mounted, others, page, refused, reset, savedIn, saving, told, type } from "../support/doc-editor.ts";

test("[REL-21] a person is told that a page loads only when it takes long", () => {
  const editor = mounted();
  editor.timers.advance(1999);
  const early = told(editor);
  editor.timers.advance(1);
  const late = told(editor);
  editor.follower().current(false);
  const failingNow = told(editor);
  reset(editor);

  expect([early, late, failingNow, told(editor)]).toStrictEqual(["", "Loading…", "Loading…", ""]);
});

test("[REL-21] a person is told that they are offline, and that a save takes long", async () => {
  const editor = editing(["a|"]);
  editor.follower().current(false);
  const offline = told(editor);
  editor.follower().current(true);
  await type(editor, "b");
  editor.timers.advance(2000);
  await answered(editor);
  const taking = editor.sent.length;

  expect([offline, taking, told(editor)]).toStrictEqual(["Offline, will save when reconnected", 1, ""]);
});

test("[REL-21] a person whose save got no answer is told that they are offline, until one gets through", async () => {
  const editor = await saving();
  editor.answering(false);
  const unanswered = told(editor);
  editor.follower().current(true);
  const still = told(editor);
  editor.answering(true);
  await answered(editor);

  expect([unanswered, still, told(editor)]).toStrictEqual(["Offline, will save when reconnected", "Offline, will save when reconnected", ""]);
});

test("[REL-21] a person who types without a break is not told that it is being saved", async () => {
  const editor = editing(["a|"]);
  await type(editor, "b");
  editor.timers.advance(1500);
  await type(editor, "c");
  editor.timers.advance(1500);
  const soon = told(editor);
  editor.timers.advance(500);

  expect([soon, told(editor)]).toStrictEqual(["", "Saving…"]);
});

test.each(["LimitExceeded", "Forbidden"] as const)("[REL-20] after %s a page is read only, and keeps what was typed", async (error) => {
  const editor = editing(["a|"]);
  await type(editor, "b");
  await refused(editor, error);

  expect([told(editor), page(editor), box(editor).getAttribute("contenteditable")]).toStrictEqual(["Read only. Your last changes are not saved.", ["ab|"], "false"]);
});

test("[REL-16] a page that is read again keeps what was typed, and the caret", async () => {
  const editor = editing(["a", "b|c"]);
  await type(editor, "1");
  others({ ...editor, follower: () => ({ ...editor.follower(), merge: () => {} }) }, (body) => { textAt(body, 0).insert(1, "theirs"); });
  reset(editor);

  expect([page(editor), box(editor) === document.activeElement]).toStrictEqual([["atheirs", "b1|c"], true]);
  expect(savedIn(editor)).toBe("atheirs\nb1c");
});

test("[REL-16] a save that fails again after the page was read again makes it read only", async () => {
  const editor = editing(["a|"]);
  await type(editor, "b");
  await refused(editor, "InvalidParams");
  const first = box(editor).getAttribute("contenteditable");
  reset(editor);
  await refused(editor, "InvalidParams");

  expect([first, box(editor).getAttribute("contenteditable"), editor.asked()]).toStrictEqual(["true", "false", 2]);
});
