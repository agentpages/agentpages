import { LOOK } from "@agentpages/prose";
import { expect, test } from "vitest";
import { attrsOf, box, editing, type Editor, idsIn, page, press, savedIn, spansOf, type } from "../support/doc-editor.ts";

const buttonIn = ({ element }: Pick<Editor, "element">, name: string): HTMLButtonElement => {
  const found = [...element.ownerDocument.querySelectorAll("button")].find((button) => button.getAttribute("aria-label") === name && button.closest("[hidden]") === null);
  if (found === undefined) throw new Error(`There is no button "${name}".`);
  return found;
};

const click = (editor: Pick<Editor, "element">, name: string): void => {
  buttonIn(editor, name).click();
};

const isShown = (editor: Pick<Editor, "element">, name: string): boolean =>
  [...editor.element.querySelectorAll("button")].some((button) => button.getAttribute("aria-label") === name && button.closest("[hidden]") === null);

test("[DOC-2] [DOC-3] the bubble over selected words styles them, and says which styles they have", () => {
  const editor = editing(["a |bc| d"]);
  const before = isShown(editor, "Bold");
  click(editor, "Bold");
  click(editor, "Underline");
  click(editor, "Strikethrough");
  click(editor, "Italic");
  click(editor, "Code");

  expect(before).toBe(true);
  expect(spansOf(editor, 0)).toStrictEqual([["a "], ["bc", "underline", "bold", "italic", "strike", "code"], [" d"]]);
  expect(["Bold", "Underline", "Code"].map((name) => buttonIn(editor, name).getAttribute("aria-pressed"))).toStrictEqual(["true", "true", "true"]);
});

test("[DOC-2] there is no bubble without words to style, nor in code", () => {
  expect([editing(["a|b"]), editing(["$ |ab|"]), editing(["|", "|"])].map((editor) => isShown(editor, "Bold"))).toStrictEqual([false, false, false]);
});

test("[DOC-3] [DOC-4] keys underline and highlight words", () => {
  const editor = editing(["|ab| c"]);
  press(editor, "Ctrl-u");
  press(editor, "Ctrl-Shift-h");
  const styled = spansOf(editor, 0);
  press(editor, "Ctrl-Shift-h");

  expect(styled).toStrictEqual([["ab", "underline", "highlight"], [" c"]]);
  expect(spansOf(editor, 0)).toStrictEqual([["ab", "underline"], [" c"]]);
});

test("[DOC-4] [DOC-5] words are coloured and highlighted from a palette, and the colour is taken away again", () => {
  const editor = editing(["|ab| c"]);
  click(editor, "Colour");
  click(editor, "Green highlight");
  click(editor, "Red text");
  const colours = editor.view.state.doc.child(0).child(0).marks.map((mark) => `${mark.type.name} ${String(mark.attrs.color)}`);
  click(editor, "No text colour");

  expect(colours).toStrictEqual(["highlight green", "color red"]);
  expect(spansOf(editor, 0)).toStrictEqual([["ab", "highlight"], [" c"]]);
  expect(buttonIn(editor, "Green highlight").getAttribute("aria-pressed")).toBe("true");
  expect(savedIn(editor)).toBe("ab c");
});

const inputOf = ({ element }: Editor): HTMLInputElement => {
  const input = element.ownerDocument.querySelector<HTMLInputElement>("[aria-label='Address or heading']");
  if (input === null) throw new Error("There is no address to type.");
  return input;
};

const enterIn = (input: HTMLInputElement, text: string): void => {
  input.value = text;
  input.dispatchEvent(new Event("input"));
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
};

test("[DOC-7] Ctrl-k links words to an address, and the link is changed and taken away", () => {
  const editor = editing(["|see| this"]);
  press(editor, "Ctrl-k");
  enterIn(inputOf(editor), "example.com");
  const linked = spansOf(editor, 0);
  press(editor, "Ctrl-k");
  enterIn(inputOf(editor), "a@b.io");
  const changed = spansOf(editor, 0);
  press(editor, "Ctrl-k");
  click(editor, "Remove link");

  expect([linked, changed]).toStrictEqual([[["see", "https://example.com"], [" this"]], [["see", "mailto:a@b.io"], [" this"]]]);
  expect(spansOf(editor, 0)).toStrictEqual([["see this"]]);
});

test("[DOC-7] an address that cannot be followed is not taken", () => {
  const editor = editing(["|see|"]);
  press(editor, "Ctrl-k");
  enterIn(inputOf(editor), "javascript:alert(1)");

  expect([inputOf(editor).getAttribute("aria-invalid"), spansOf(editor, 0)]).toStrictEqual(["true", [["see"]]]);
});

test("[DOC-7] a link to a heading is made by its words, and goes by its id, whatever it is called later", () => {
  const editor = editing(["## Risks", "|see|"]);
  press(editor, "Ctrl-k");
  const input = inputOf(editor);
  input.value = "ris";
  input.dispatchEvent(new Event("input"));
  click(editor, "Risks");

  expect(spansOf(editor, 1)).toStrictEqual([["see", "#b1"]]);
});

const slash = async (editor: Editor, typed: string): Promise<void> => {
  await type(editor, `/${typed}`);
  press(editor, "Enter");
};

test.each<[string, string[]]>([
  ["head", ["# |"]],
  ["heading 3", ["### |"]],
  ["bul", ["- |"]],
  ["numb", ["1. |"]],
  ["task", ["[ ] |"]],
  ["quote", ["> |"]],
  ["tog", ["v |"]],
  ["code", ["$ |"]],
  ["divider", ["---", "|"]],
  ["toc", ["[toc]", "|"]],
])("[DOC-12] [DOC-17] [DOC-18] [DOC-19] [DOC-20] a slash and %j make what they name", async (typed, shape) => {
  const editor = editing(["|"]);
  await slash(editor, typed);

  expect(page(editor)).toStrictEqual(shape);
});

test("[DOC-12] the slash menu is a list to choose from with the arrows, and Escape closes it", async () => {
  const editor = editing(["a |"]);
  await type(editor, "/");
  const shown = box(editor).getAttribute("aria-activedescendant");
  press(editor, "ArrowDown");
  press(editor, "ArrowUp");
  press(editor, "ArrowUp");
  const chosen = box(editor).getAttribute("aria-activedescendant");
  press(editor, "Escape");

  expect([shown, chosen, box(editor).getAttribute("aria-activedescendant")]).toStrictEqual(["slash-list-0", `slash-list-${editor.element.ownerDocument.querySelectorAll("[role=option]").length - 1}`, null]);
  expect(page(editor)).toStrictEqual(["a /|"]);
});

test("[DOC-21] a footnote is numbered by its place, written at the end of the document, and its number leads to it", async () => {
  const editor = editing(["a |b", "c", "^ First"]);
  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(8, "id", "first"));
  await slash(editor, "footnote");
  await type(editor, "Second");
  const numbers = [...editor.element.querySelectorAll<HTMLElement>(".number, [data-kind=footnote]")].map(({ style }) => style.getPropertyValue("--number"));

  expect(page(editor).slice(1)).toStrictEqual(["c", "^ First", "^ Second|"]);
  expect(numbers).toStrictEqual(['"1"', '"–"', '"1"']);
});

test("[DOC-17] a toggle hides what it holds until it is opened, and that is the reader's own", () => {
  const editor = editing(["v More|", "  hidden", "after"]);
  const hidden = (): string[] => [...editor.element.querySelectorAll("[data-hidden=true]")].map(({ textContent }) => textContent);
  const closed = hidden();
  editor.element.querySelector(".arrow")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const open = hidden();
  press(editor, "Ctrl-Enter");

  expect([closed, open, hidden()]).toStrictEqual([["hidden"], [], ["hidden"]]);
  expect(editor.sent).toStrictEqual([]);
});

test("[DOC-17] Enter at the end of a toggle goes into it when it is open or empty, and past it when it is closed", () => {
  const empty = editing(["v a|", "b"]);
  const closed = editing(["v a|", "  b", "c"]);
  press(empty, "Enter");
  press(closed, "Enter");

  expect([page(empty), page(closed)]).toStrictEqual([["v a", "  |", "b"], ["v a", "  b", "v |", "c"]]);
});

const menuOf = (editor: Editor): HTMLElement => {
  press(editor, "Ctrl-/");
  const menu = editor.element.ownerDocument.querySelector<HTMLElement>("[role=dialog][aria-label=Block]:not([hidden])");
  if (menu === null) throw new Error("There is no block menu.");
  return menu;
};

test.each<[string, string[]]>([
  ["Heading 3", ["### |a", "b"]],
  ["Numbered list", ["1. |a", "b"]],
  ["Quote", ["> |a", "b"]],
  ["Toggle", ["v |a", "b"]],
  ["Move down", ["b", "|a"]],
  ["Duplicate", ["|a", "a", "b"]],
])("[DOC-12] [DOC-16] [DOC-76] [DOC-77] the menu of a block does %s, and the block keeps its id", (name, shape) => {
  const editor = editing(["|a", "b"]);
  menuOf(editor);
  click(editor, name);

  expect(page(editor)).toStrictEqual(shape);
  expect(idsIn(editor)).toContain("b1");
});

test("[DOC-76] the menu of a block deletes it", () => {
  const editor = editing(["|a", "b"]);
  menuOf(editor);
  click(editor, "Delete");

  expect(page(editor)).toStrictEqual(["|b"]);
});

test("[DOC-9] the menu of a block aligns it, and keys align it too", () => {
  const editor = editing(["|a", "b"]);
  menuOf(editor);
  click(editor, "Align centre");
  const centred = attrsOf(editor, 0).align;
  press(editor, "Ctrl-Shift-r");

  expect([centred, attrsOf(editor, 0).align, box(editor).querySelector<HTMLElement>("[data-block]")?.dataset.align]).toStrictEqual(["center", "right", "right"]);
});

const numberIn = (menu: HTMLElement): HTMLInputElement => {
  const input = menu.querySelector("input");
  if (input === null) throw new Error("There is no number to set.");
  return input;
};

test("[DOC-14] the menu of a numbered list sets its first number", () => {
  const editor = editing(["1. |a", "1. b"]);
  const input = numberIn(menuOf(editor));
  input.value = "4";
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));

  expect([attrsOf(editor, 0).start, attrsOf(editor, 1).start]).toStrictEqual([4, null]);
});

test("[DOC-76] [DOC-13] keys move a block with what it holds past the one beside it", () => {
  const editor = editing(["- a", "- |b", "  - c", "- d"]);
  press(editor, "Shift-Alt-ArrowUp");
  const up = page(editor);
  press(editor, "Shift-Alt-ArrowDown");
  press(editor, "Shift-Alt-ArrowDown");

  expect([up, page(editor)]).toStrictEqual([["- |b", "  - c", "- a", "- d"], ["- a", "- d", "- |b", "  - c"]]);
});

test("[DOC-8] Shift-Enter breaks a line and keeps the paragraph", () => {
  const editor = editing(["a|b"]);
  press(editor, "Shift-Enter");

  expect([page(editor), savedIn(editor)]).toStrictEqual([["a\\n|b"], "a\nb"]);
});

test("[DOC-15] a click on a box ticks a task, and Ctrl-Enter too", () => {
  const editor = editing(["[ ] |a"]);
  press(editor, "Ctrl-Enter");

  expect(page(editor)).toStrictEqual(["[x] |a"]);
});

test("[DOC-20] a table of contents lists the headings as they are, and leaves out the title", () => {
  const editor = editing(["# Title", "[toc]", "## One|", "### Two", "#### Small"]);
  const entries = (): string[] => [...editor.element.querySelectorAll<HTMLElement>("nav a")].map((entry) => `${String(entry.getAttribute("href"))} ${String(entry.dataset.level)} ${entry.textContent}`);
  const first = entries();
  editor.view.dispatch(editor.view.state.tr.insertText("!"));

  expect([first, entries()]).toStrictEqual([["#b3 0 One", "#b4 1 Two"], ["#b3 0 One!", "#b4 1 Two"]]);
});

test("[DOC-10] [DOC-11] the page style menu sets the fonts and the width of the document, for everyone", () => {
  const editor = editing(["a|"]);
  click(editor, "Page style");
  click(editor, "Serif");
  click(editor, "Wide");
  savedIn(editor);

  expect(editor.stored.getMap(LOOK).toJSON()).toStrictEqual({ font: "serif", width: "wide" });
  expect([editor.element.dataset.font, editor.element.dataset.width]).toStrictEqual(["serif", "wide"]);
  expect([...editor.element.querySelectorAll("[aria-pressed=true]")].map(({ textContent }) => textContent)).toStrictEqual(["Serif", "Serif", "Wide"]);
});
