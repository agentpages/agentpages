import { expect, test } from "vitest";
import { editing } from "../support/doc-editor.ts";

test("[DOC-2] [DOC-3] [DOC-7] bubble toolbar renders tools container, code sign and shortcut, link shortcut, and colour trigger sign", () => {
  const editor = editing(["a |bc| d"]);
  const code = editor.element.querySelector<HTMLButtonElement>('[role="toolbar"][aria-label="Style"] .tools button[aria-label="Code"]');
  const link = editor.element.querySelector<HTMLButtonElement>('[role="toolbar"][aria-label="Style"] .tools button[aria-label="Link"]');
  const colour = editor.element.querySelector<HTMLButtonElement>('[role="toolbar"][aria-label="Style"] .tools button[aria-label="Colour"]');

  expect(code?.textContent).toBe("<>");
  expect(code?.title).toMatch(/^Code \((Ctrl\+E|⌘E)\)$/u);
  expect(link?.title).toMatch(/^Link \((Ctrl\+K|⌘K)\)$/u);
  expect(colour?.textContent).toBe("A");
});

test("[DOC-4] [DOC-5] bubble colour palette starts hidden with labelled swatch groups and headings", () => {
  const editor = editing(["a |bc| d"]);
  const colors = editor.element.querySelector<HTMLElement>('[role="toolbar"][aria-label="Style"] .colors');
  const textHeading = editor.element.querySelector('[role="toolbar"][aria-label="Style"] .colors [role="group"][aria-label="Text"].swatches small');
  const highlightHeading = editor.element.querySelector('[role="toolbar"][aria-label="Style"] .colors [role="group"][aria-label="Highlight"].swatches small');

  expect(colors?.hidden).toBe(true);
  expect(textHeading?.textContent).toBe("Text");
  expect(highlightHeading?.textContent).toBe("Highlight");
});

test("[DOC-4] [DOC-5] bubble colour swatches show A signs, label null highlight, and set colour datasets only on colours", () => {
  const editor = editing(["a |bc| d"]);
  const noText = editor.element.querySelector<HTMLButtonElement>('[role="group"][aria-label="Text"] button[aria-label="No text colour"]');
  const redText = editor.element.querySelector<HTMLButtonElement>('[role="group"][aria-label="Text"] button[aria-label="Red text"]');
  const noHighlight = editor.element.querySelector<HTMLButtonElement>('[role="group"][aria-label="Highlight"] button[aria-label="No highlight"]');
  const greenHighlight = editor.element.querySelector<HTMLButtonElement>('[role="group"][aria-label="Highlight"] button[aria-label="Green highlight"]');

  expect(noText?.textContent).toBe("A");
  expect(noHighlight?.textContent).toBe("A");
  expect(noText?.dataset.color).toBeUndefined();
  expect(redText?.dataset.color).toBe("red");
  expect(noHighlight?.dataset.highlight).toBeUndefined();
  expect(greenHighlight?.dataset.highlight).toBe("green");
});

test("[DOC-2] bubble stays hidden for whitespace-only selection and detaches Alt+F10 listener on close", () => {
  const spaces = editing(["a|   |b"]);
  expect(spaces.element.querySelector<HTMLElement>('[role="toolbar"][aria-label="Style"]')?.hidden).toBe(true);

  const editor = editing(["a |bc| d"]);
  expect(editor.element.querySelector<HTMLElement>('[role="toolbar"][aria-label="Style"]')?.hidden).toBe(false);
  const dom = editor.view.dom;
  editor.close();
  const event = new KeyboardEvent("keydown", { key: "F10", altKey: true, cancelable: true });
  dom.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(false);
});
