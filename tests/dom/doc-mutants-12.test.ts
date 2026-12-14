import { expect, onTestFinished, test, vi } from "vitest";
import * as Y from "yjs";
import { box, editing, mounted, selectBlock } from "../support/doc-editor.ts";

test("[DOC-7] [DOC-12] page style button starts hidden before a document loads, labels its font groups, and does not re-observe on status updates", () => {
  const fresh = mounted();
  expect(fresh.element.querySelector<HTMLButtonElement>('button[aria-label="Page style"]')?.hidden).toBe(true);

  const editor = editing(["plain|"]);
  const trigger = editor.element.querySelector<HTMLButtonElement>('button[aria-label="Page style"]');
  trigger?.click();
  const dialog = editor.element.querySelector('[role="dialog"][aria-label="Page style"]');
  expect(dialog?.querySelector('[role="group"][aria-label="Text"] small')?.textContent).toBe("Text");

  const observe = vi.spyOn(Y.Map.prototype, "observe");
  onTestFinished(() => {
    observe.mockRestore();
  });
  editor.follower().current(false);
  expect(observe).not.toHaveBeenCalled();
});

test("[DOC-15] [DOC-7] toggle arrow has button role and NodeSelection on a closed toggle leaves it closed", () => {
  const editor = editing(["v header|", "  body"]);
  expect(box(editor).querySelector('[data-kind="toggle"] .arrow')?.getAttribute("role")).toBe("button");
  selectBlock(editor, 0);
  expect(box(editor).querySelector<HTMLElement>('[data-kind="toggle"]')?.dataset.open).toBe("false");
});
