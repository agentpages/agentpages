import { expect, test } from "vitest";
import { editing, press, type } from "../support/doc-editor.ts";

test("[DOC-9] [DOC-14] block menu shows heading sign, marks task list unpressed on paragraph, and converts heading back to paragraph", () => {
  const plain = editing(["hello|"]);
  press(plain, "Ctrl-/");
  const menu = plain.element.querySelector("[role=dialog][aria-label=Block]");
  expect(menu?.querySelector('[aria-label="Heading 1"]')?.textContent).toBe("H1");
  expect(menu?.querySelector('[aria-label="Task list"]')?.getAttribute("aria-pressed")).toBe("false");

  const headed = editing(["# title|"]);
  press(headed, "Ctrl-/");
  headed.element.querySelector<HTMLButtonElement>('[role=dialog][aria-label=Block] [aria-label="Text"]')?.click();
  expect(headed.view.state.doc.child(0).attrs.kind).toBe("paragraph");
});

test("[DOC-18] slash menu finds numbered list by ordered and task list by todo", async () => {
  const ordered = editing(["|"]);
  await type(ordered, "/ordered");
  expect(ordered.element.querySelector('[role=listbox] [aria-label="Numbered list"]')).not.toBeNull();

  const task = editing(["|"]);
  await type(task, "/todo");
  expect(task.element.querySelector('[role=listbox] [aria-label="Task list"]')).not.toBeNull();
});

const pick = (root: ParentNode, selector: string): HTMLElement => {
  const node = root.querySelector(selector);
  if (node instanceof HTMLElement) return node;
  throw new TypeError(`Missing ${selector}`);
};

test("[DOC-7] [DOC-12] page style button shows Aa sign, marks Sans pressed by default, and sets dataset.font only on font swatches", () => {
  const editor = editing(["plain|"]);
  const trigger = pick(editor.element, 'button[aria-label="Page style"]');
  expect(trigger.textContent).toBe("Aa");
  trigger.click();
  const dialog = pick(editor.element, '[role="dialog"][aria-label="Page style"]');
  const textGroup = pick(dialog, '[role="group"][aria-label="Text"]');
  const pageGroup = pick(dialog, '[role="group"][aria-label="Page"]');
  expect(pick(textGroup, 'button[aria-label="Sans"]').getAttribute("aria-pressed")).toBe("true");
  expect(pick(textGroup, 'button[aria-label="Serif"]').dataset.font).toBe("serif");
  expect(pick(pageGroup, 'button[aria-label="Wide"]').dataset.font).toBeUndefined();
});
