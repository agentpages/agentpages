import { afterEach, expect, test, vi } from "vitest";
import { editing, type Editor } from "../support/doc-editor.ts";
import { saved, typeIn } from "../support/doc-session.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

const typing = (): Editor => {
  const editor = editing(["a"]);
  typeIn(editor, ["b1", "1"]);
  return editor;
};

const become = (visibility: DocumentVisibilityState): void => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(visibility);
  document.dispatchEvent(new Event("visibilitychange"));
};

const hide = (): void => {
  become("hidden");
};

const leave = (): void => {
  window.dispatchEvent(new Event("pagehide"));
};

/** Whether the browser is asked to warn a person who leaves. */
const warns = (): boolean => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

test.each([["is hidden", hide], ["is left", leave]])("a page that %s is saved at once", (_name, go) => {
  const editor = typing();
  go();

  expect(editor.sent.length).toBe(1);
});

test("a page that is shown again is saved when it would be anyway", () => {
  const editor = typing();
  become("visible");

  expect(editor.sent.length).toBe(0);
});

test("a person who leaves is warned while their text is not saved", async () => {
  const before = editing(["a"]);
  const untouched = warns();
  typeIn(before, ["b1", "1"]);
  const unsaved = warns();
  await saved(before);

  expect([untouched, unsaved, warns()]).toStrictEqual([false, true, false]);
});

test("an editor that was closed does nothing when the page is left", () => {
  const editor = typing();
  editor.session.close();
  hide();
  leave();

  expect([editor.sent.length, warns()]).toStrictEqual([1, false]);
});
