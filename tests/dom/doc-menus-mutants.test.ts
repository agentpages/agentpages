import { LOOK } from "@agentpages/prose";
import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test, vi } from "vitest";
import { box, editing, type Editor, mounted, others, page, press, reset, savedIn, spansOf, type } from "../support/doc-editor.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

const buttonIn = (editor: Pick<Editor, "element">, name: string): HTMLButtonElement => {
  const buttons = editor.element.querySelectorAll<HTMLButtonElement>(`button[aria-label="${name}"]`);
  for (const button of buttons) if (button.closest("[hidden]") === null) return button;
  throw new Error(`No visible button ${name}`);
};

const pick = (root: ParentNode, selector: string): HTMLElement => {
  const element = root.querySelector<HTMLElement>(selector);
  if (element === null) throw new Error(`No element for ${selector}`);
  return element;
};

const inputIn = (root: ParentNode, selector: string): HTMLInputElement => {
  const input = root.querySelector<HTMLInputElement>(selector);
  if (input === null) throw new Error(`No input for ${selector}`);
  return input;
};

const item = (parent: Element, at: number): Element => {
  const node = parent.children.item(at);
  if (node === null) throw new Error(`No child at ${at}`);
  return node;
};

const flushTimer = (): Promise<void> => new Promise((done) => { setTimeout(done, 0); });

test("[DOC-2] [DOC-12] [DOC-76] buttons carry accessible attributes, SVG icons, and non-Mac shortcut labels", () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Linux");
  const editor = editing(["|ab|"]);
  const bold = buttonIn(editor, "Bold");
  const strike = buttonIn(editor, "Strikethrough");
  const colour = buttonIn(editor, "Colour");
  const linkIcon = pick(buttonIn(editor, "Link"), "svg");
  press(editor, "Ctrl-/");
  const textBtn = buttonIn(editor, "Text");
  const bulletBtn = buttonIn(editor, "Bulleted list");
  const delBtn = buttonIn(editor, "Delete");
  const toggleBtn = buttonIn(editor, "Toggle");
  const moveUpBtn = buttonIn(editor, "Move up");
  const moveDownBtn = buttonIn(editor, "Move down");
  const orderedBtn = buttonIn(editor, "Numbered list");
  const quoteBtn = buttonIn(editor, "Quote");

  expect([bold.getAttribute("type"), bold.getAttribute("tabindex"), pick(bold, "span").getAttribute("aria-hidden")]).toStrictEqual(["button", "-1", "true"]);
  expect([bold.title, strike.title, colour.title]).toStrictEqual(["Bold (Ctrl+B)", "Strikethrough (Shift+Ctrl+X)", "Colour"]);
  expect([linkIcon.namespaceURI, linkIcon.getAttribute("viewBox"), pick(linkIcon, "path").getAttribute("d")]).toStrictEqual(["http://www.w3.org/2000/svg", "0 0 20 20", expect.stringContaining("M8.5 11.5")]);
  expect([item(textBtn, 0).tagName, item(textBtn, 0).getAttribute("aria-hidden"), item(textBtn, 1).textContent, item(textBtn, 2).getAttribute("aria-hidden"), item(textBtn, 2).textContent]).toStrictEqual(["SPAN", "true", "Text", "true", "Ctrl+Alt+0"]);
  expect([item(bulletBtn, 0).tagName.toLowerCase(), delBtn.children.length]).toStrictEqual(["svg", 2]);
  expect([toggleBtn, delBtn, moveUpBtn, moveDownBtn, orderedBtn, quoteBtn].map((btn) => pick(btn, "path").getAttribute("d"))).toStrictEqual([expect.stringContaining("M4 7"), expect.stringContaining("M4 6"), expect.stringContaining("M10 16"), expect.stringContaining("M10 4v12M5 11"), expect.stringContaining("M9 5h8"), expect.stringContaining("M4 4v12M8 6")]);
});

test("[DOC-2] [DOC-76] Mac user agent formats shortcut labels with macOS modifier symbols", () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Macintosh");
  const editor = editing(["|ab|"]);
  const strike = buttonIn(editor, "Strikethrough");
  press(editor, "Ctrl-/");
  const moveUp = buttonIn(editor, "Move up");
  const duplicate = buttonIn(editor, "Duplicate");

  expect(strike.title).toBe("Strikethrough (⇧⌘X)");
  expect([pick(moveUp, "kbd").textContent, pick(duplicate, "kbd").textContent]).toStrictEqual(["⇧⌥↑", "⌘D"]);
});

test("[DOC-12] slash menu supports aria-selected, scrollIntoView, and Escape focus return", async () => {
  const scrolled = vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => {});
  const editor = editing(["|"]);
  await type(editor, "/");
  const list = pick(editor.element, "#slash-list");
  const listHidden = list.hidden;
  const initialSelected = [item(list, 0).getAttribute("aria-selected"), item(list, 1).getAttribute("aria-selected")];
  const handledDown = press(editor, "ArrowDown");
  const handledShift = press(editor, "Shift");
  const afterDown = [item(list, 0).getAttribute("aria-selected"), item(list, 1).getAttribute("aria-selected")];
  pick(list, "[role=option]").focus();
  list.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

  expect([listHidden, initialSelected, handledDown, handledShift, afterDown, document.activeElement === box(editor)]).toStrictEqual([false, ["true", "false"], true, false, ["false", "true"], true]);
  expect(scrolled).toHaveBeenCalledWith({ block: "nearest" });
});

test("[DOC-12] slash menu Tab inserts the active item and clicking an option restores editor focus", async () => {
  const editor = editing(["|"]);
  await type(editor, "/head");
  expect(press(editor, "Tab")).toBe(true);
  expect(page(editor)).toStrictEqual(["# |"]);

  const second = editing(["|"]);
  await type(second, "/quote");
  const option = pick(second.element, "[role=option]");
  option.focus();
  option.click();

  expect([page(second), document.activeElement === box(second)]).toStrictEqual([["> |"], true]);
});

test("[DOC-12] slash menu hides on zero matches, ignores non-typing slashes, survives remote edits, and resets on a new slash", async () => {
  const editor = editing(["a|", "/"]);
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 5)));
  expect(box(editor).getAttribute("aria-controls")).toBeNull();

  const second = editing(["|", "/"]);
  await type(second, "/");
  others(second, (body) => { body.insert(body.length, "x"); });
  const stayedOpen = box(second).getAttribute("aria-controls");
  await type(second, "zzzzz");
  const hiddenOnEmpty = box(second).getAttribute("aria-controls");
  const third = editing(["|", "/"]);
  await type(third, "/");
  press(third, "Escape");
  third.view.dispatch(third.view.state.tr.insertText("x ", 1));

  expect([stayedOpen, hiddenOnEmpty, box(third).getAttribute("aria-controls")]).toStrictEqual(["slash-list", null, "slash-list"]);
});

test("[DOC-12] slash menu hides on blur and cleans up its element and blur listener on close", async () => {
  const live = editing(["|"]);
  const removed = vi.spyOn(box(live), "removeEventListener");
  await type(live, "/");
  box(live).dispatchEvent(new FocusEvent("blur"));
  const hiddenAfterBlur = pick(live.element, "#slash-list").hidden;
  live.view.destroy();
  const listAfterDestroy = live.element.querySelector("#slash-list");
  const blurRemovals = removed.mock.calls.filter(([kind]) => kind === "blur");

  expect([hiddenAfterBlur, listAfterDestroy, blurRemovals.length]).toStrictEqual([true, null, 4]);
});

test("[DOC-10] [DOC-11] page style dialog has groups, headingFont attribute, toggle, outside click, and Escape", () => {
  const editor = editing(["a|"]);
  const toggle = buttonIn(editor, "Page style");
  toggle.click();
  const dialog = pick(editor.element, "[role=dialog][aria-label='Page style']");
  const groups = [...dialog.querySelectorAll("[role=group]")].map((group) => group.getAttribute("aria-label"));
  pick(dialog, "[aria-label=Headings] [aria-label=Mono]").click();
  const headingAttr = editor.element.dataset.headingfont;
  window.dispatchEvent(new PointerEvent("pointerdown"));
  const openAfterWindow = dialog.hidden;
  toggle.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  const openAfterToggleDown = dialog.hidden;
  document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  const hiddenAfterOutside = dialog.hidden;
  toggle.click();
  toggle.click();
  const hiddenAfterSecondClick = dialog.hidden;
  toggle.click();
  dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  const focusedToggle = document.activeElement === toggle;
  const dialogRemoved = vi.spyOn(dialog, "remove");
  const toggleRemoved = vi.spyOn(toggle, "remove");
  const winRemoved = vi.spyOn(window, "removeEventListener");
  editor.close();

  expect([groups, headingAttr, openAfterWindow, openAfterToggleDown, hiddenAfterOutside, hiddenAfterSecondClick, dialog.hidden, focusedToggle]).toStrictEqual([["Text", "Headings", "Page"], "mono", false, false, true, true, true, true]);
  expect([dialogRemoved.mock.calls.length, toggleRemoved.mock.calls.length]).toStrictEqual([1, 1]);
  expect(winRemoved).toHaveBeenCalledWith("pointerdown", expect.any(Function));
});

test("[DOC-10] [DOC-11] page style removes deleted attributes and tolerates uninitialized or detached editors", () => {
  const unready = mounted();
  expect(() => { pick(unready.element, "[aria-label='Page style'] [aria-label=Serif]").click(); }).not.toThrow();
  const editor = editing(["a|"]);
  buttonIn(editor, "Page style").click();
  buttonIn(editor, "Serif").click();
  savedIn(editor);
  expect(editor.element.dataset.font).toBe("serif");
  editor.stored.getMap(LOOK).delete("font");
  reset(editor);
  expect(editor.element.dataset.font).toBeUndefined();
  box(editor).remove();
  editor.stored.getMap(LOOK).set("font", "mono");
  expect(() => { reset(editor); }).not.toThrow();
});

test("[DOC-2] [DOC-4] [DOC-7] bubble reports unpressed states, toggles colour palette, and opens link editor", () => {
  const editor = editing(["|ab| c"]);
  const unpressed = [buttonIn(editor, "Bold").getAttribute("aria-pressed"), buttonIn(editor, "Link").getAttribute("aria-pressed")];
  const colour = buttonIn(editor, "Colour");
  const beforeExp = colour.getAttribute("aria-expanded");
  colour.click();
  const openExp = colour.getAttribute("aria-expanded");
  const swatchOff = buttonIn(editor, "Red highlight").getAttribute("aria-pressed");
  colour.click();
  const closedExp = colour.getAttribute("aria-expanded");
  buttonIn(editor, "Link").click();
  const input = inputIn(editor.element, "[aria-label='Address or heading']");
  input.value = "https://example.com";
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 1, 3)));

  expect([unpressed, beforeExp, openExp, swatchOff, closedExp]).toStrictEqual([["false", "false"], "false", "true", "false", "false"]);
  expect([spansOf(editor, 0), buttonIn(editor, "Link").getAttribute("aria-pressed")]).toStrictEqual([[["ab", "https://example.com"], [" c"]], "true"]);
});

test("[DOC-2] bubble hides on collapse or drag, returns after pointerup, and handles Alt-F10 and Escape", async () => {
  const editor = editing(["|ab| c"]);
  const toolbar = pick(editor.element, "[role=toolbar][aria-label=Style]");
  expect([press(editor, "F10"), press(editor, "Alt-F9"), press(editor, "Alt-F10")]).toStrictEqual([false, false, true]);
  expect(document.activeElement === buttonIn(editor, "Bold")).toBe(true);
  toolbar.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  expect([toolbar.hidden, document.activeElement === box(editor)]).toStrictEqual([true, true]);

  await flushTimer();
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 1, 2)));
  expect(toolbar.hidden).toBe(false);
  box(editor).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 1, 3)));
  expect(toolbar.hidden).toBe(true);
  document.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
  await flushTimer();
  expect(toolbar.hidden).toBe(false);

  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 1)));
  expect([toolbar.hidden, press(editor, "Alt-F10")]).toStrictEqual([true, false]);
});
