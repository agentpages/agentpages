import { expect, test } from "vitest";
import { editing, press } from "../support/doc-editor.ts";

const styleButton = (root: ParentNode, label: string): HTMLElement | null =>
  root.querySelector<HTMLElement>(`[role="toolbar"][aria-label="Style"] [aria-label="${label}"]`);

test("[DOC-4] bubble toolbar shows style signs and shortcut titles for bold, italic, underline, and strikethrough", () => {
  const editor = editing(["|hello|"]);
  expect(styleButton(editor.element, "Bold")?.textContent).toBe("B");
  expect(styleButton(editor.element, "Italic")?.title).toContain("I)");
  expect(styleButton(editor.element, "Underline")?.textContent).toBe("U");
  expect(styleButton(editor.element, "Underline")?.title).toContain("U)");
  expect(styleButton(editor.element, "Strikethrough")?.textContent).toBe("S");
});

test("[DOC-7] [DOC-12] closing an editor stops the page style outside-click listener", () => {
  const editor = editing(["plain|"]);
  editor.element.querySelector<HTMLButtonElement>('button[aria-label="Page style"]')?.click();
  const dialog = editor.element.querySelector<HTMLElement>('[role="dialog"][aria-label="Page style"]');
  expect(dialog?.hidden).toBe(false);

  editor.close();
  document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  expect(dialog?.hidden).toBe(false);
});

test("[DOC-9] [DOC-14] block menu Move up moves the selected block before the preceding block", () => {
  const editor = editing(["first", "second|"]);
  press(editor, "Ctrl-/");
  editor.element.querySelector<HTMLButtonElement>('[role=dialog][aria-label=Block] [aria-label="Move up"]')?.click();
  expect(editor.view.state.doc.children.map((node) => node.textContent)).toStrictEqual(["second", "first"]);
});

test("[DOC-9] [DOC-14] Task list choice shows its Shift-Mod-9 shortcut", () => {
  const editor = editing(["|"]);
  press(editor, "Ctrl-/");
  editor.element.querySelector<HTMLButtonElement>('[role=dialog][aria-label=Block] [aria-label="Turn into"]')?.click();
  const taskOption = [...editor.element.querySelectorAll<HTMLElement>('[role="menuitem"], [role="option"], button')].find((el) => el.textContent.includes("Task list"));
  expect(taskOption?.textContent).toContain("9");
});
