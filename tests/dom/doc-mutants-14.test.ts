import { expect, test } from "vitest";
import { editing, press, type } from "../support/doc-editor.ts";

const styleButton = (root: ParentNode, label: string): HTMLElement | null =>
  root.querySelector<HTMLElement>(`[role="toolbar"][aria-label="Style"] [aria-label="${label}"]`);

const blockMenuButton = (root: ParentNode, label: string): HTMLButtonElement | null =>
  root.querySelector<HTMLButtonElement>(`[role=dialog][aria-label=Block] [aria-label="${label}"]`);

test("[DOC-4] bubble toolbar shows style signs and shortcut titles for bold, italic, underline, and strikethrough", () => {
  const editor = editing(["|hello|"]);
  expect(styleButton(editor.element, "Bold")?.textContent).toBe("B");
  expect(styleButton(editor.element, "Italic")?.textContent).toBe("I");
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

test("[DOC-9] [DOC-14] Task list and Bulleted list choices show their shortcuts and pressed state", () => {
  const editor = editing(["|"]);
  press(editor, "Ctrl-/");
  blockMenuButton(editor.element, "Turn into")?.click();
  expect(blockMenuButton(editor.element, "Task list")?.textContent).toContain("9");
  expect(blockMenuButton(editor.element, "Bulleted list")?.textContent).toContain("8");
  blockMenuButton(editor.element, "Bulleted list")?.click();
  press(editor, "Ctrl-/");
  expect(blockMenuButton(editor.element, "Bulleted list")?.getAttribute("aria-pressed")).toBe("true");
});

test("[DOC-14] slash menu finds Bulleted list by unordered and Text by paragraph", async () => {
  const slash = editing(["|"]);
  await type(slash, "/unordered");
  const bullets = [...slash.element.querySelectorAll<HTMLElement>("[role=listbox][aria-label=Insert] [role=option]")].filter((el) => el.hidden === false);
  expect(bullets.map((el) => el.getAttribute("aria-label"))).toStrictEqual(["Bulleted list"]);

  const textSlash = editing(["|"]);
  await type(textSlash, "/paragraph");
  const text = [...textSlash.element.querySelectorAll<HTMLElement>("[role=listbox][aria-label=Insert] [role=option]")].filter((el) => el.hidden === false);
  expect(text.map((el) => el.getAttribute("aria-label"))).toStrictEqual(["Text"]);
});
