import { afterEach, expect, test, vi } from "vitest";
import { editing, type Editor, type } from "../support/doc-editor.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

const typing = async (): Promise<Editor> => {
  const editor = editing(["a|"]);
  await type(editor, "1");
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
  window.dispatchEvent(new Event("beforeunload"));
};

test.each([["is hidden", hide], ["is left", leave]])("a page that %s is saved at once", async (_name, go) => {
  const editor = await typing();
  go();

  expect(editor.sent.length).toBe(1);
});

test("a page that is shown again is saved when it would be anyway", async () => {
  const editor = await typing();
  become("visible");

  expect(editor.sent.length).toBe(0);
});

test("an editor that was closed does nothing when the page is left", async () => {
  const editor = await typing();
  editor.close();
  hide();
  leave();

  expect(editor.sent.length).toBe(0);
});
