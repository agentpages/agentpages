import { NodeSelection, TextSelection } from "prosemirror-state";
import { afterEach, expect, test, vi } from "vitest";
import { box, editing, type Editor, paste, press, reset, spansOf, type } from "../support/doc-editor.ts";
import { posOf } from "../support/doc-tables.ts";

const getEl = (root: ParentNode, selector: string): HTMLElement => {
  const found = root.querySelector(selector);
  if (found instanceof HTMLElement) return found;
  throw new TypeError(`Missing ${selector}`);
};

afterEach(() => { vi.restoreAllMocks(); });

const labelsIn = (root: ParentNode, selector: string): (string | null)[] =>
  Array.from(root.querySelectorAll(selector), (el) => el.getAttribute("aria-label"));

const fillAddress = (dialog: ParentNode, { value, submit }: { value: string; submit: boolean }): HTMLInputElement => {
  const field = dialog.querySelector("[aria-label='Address or heading']");
  if (!(field instanceof HTMLInputElement)) throw new TypeError("Missing address input");
  field.value = value;
  field.dispatchEvent(new Event("input"));
  if (submit) field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  return field;
};

const selectAndAlign = (editor: Editor, [from, to]: [number, number]): void => {
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, from, to)));
  press(editor, "Shift-Ctrl-e");
};

const replaceSlash = async (editor: Editor, text: string): Promise<void> => {
  const { tr, doc } = editor.view.state;
  editor.view.dispatch(tr.delete(1, doc.content.size - 1));
  await type(editor, text);
};

test("[DOC-12] [DOC-14] slash menu ranks prefix matches first, trims spaces, finds code by keyword, and renders sign and icon", async () => {
  const editor = editing(["|"]);
  const list = getEl(editor.element, "[role=listbox][aria-label=Insert]");

  await type(editor, "/co");
  const coLabels = labelsIn(list, "[role=option]");
  const codeIcon = list.querySelector("[aria-label='Code'] path")?.getAttribute("d");

  await replaceSlash(editor, "/ code ");
  const trimmedLabels = labelsIn(list, "[role=option]");

  await replaceSlash(editor, "/pre");
  const keywordLabels = labelsIn(list, "[role=option]");

  await replaceSlash(editor, "/text");
  const textSign = getEl(list, "[aria-label='Text'] > span");

  expect(coLabels[0]).toBe("Code");
  expect(coLabels).toContain("Toggle");
  expect(codeIcon).toBe("M7 6l-4 4 4 4M13 6l4 4-4 4");
  expect(trimmedLabels).toStrictEqual(["Code"]);
  expect(keywordLabels).toStrictEqual(["Code"]);
  expect([textSign.className, textSign.textContent]).toStrictEqual(["sign", "T"]);
});

test("[DOC-76] [DOC-14] [DOC-9] block handle starts hidden, and block menu orders kinds, marks quote and code active, and aligns left or justify", () => {
  const editor = editing(["plain|"]);
  expect(getEl(editor.element, ".handle").hidden).toBe(true);

  press(editor, "Ctrl-/");
  const menu = getEl(editor.element, "[role=dialog][aria-label=Block]");
  const firstTwo = [menu.children[0]?.getAttribute("aria-label"), menu.children[1]?.className];
  const quoteOnPlain = getEl(menu, "[aria-label='Quote']").getAttribute("aria-pressed");
  const leftIcon = menu.querySelector("[aria-label='Align left'] path")?.getAttribute("d");
  const justifyIcon = menu.querySelector("[aria-label='Justify'] path")?.getAttribute("d");
  getEl(menu, "[aria-label='Justify']").click();
  const justified: unknown = editor.view.state.doc.child(0).attrs.align;

  press(editor, "Ctrl-/");
  getEl(menu, "[aria-label='Quote']").click();
  press(editor, "Ctrl-/");
  const quoteOnQuote = getEl(menu, "[aria-label='Quote']").getAttribute("aria-pressed");
  getEl(menu, "[aria-label='Code']").click();
  press(editor, "Ctrl-/");
  const codeOnCode = getEl(menu, "[aria-label='Code']").getAttribute("aria-pressed");

  expect(firstTwo).toStrictEqual(["Text", "tools headings"]);
  expect([quoteOnPlain, quoteOnQuote, codeOnCode]).toStrictEqual(["false", "true", "true"]);
  expect([leftIcon, justifyIcon, justified]).toStrictEqual(["M3 5h14M3 10h8M3 15h11", "M3 5h14M3 10h14M3 15h14", "justify"]);
});

test("[DOC-7] link editor excludes empty headings, hides heading matches for bare domains, accepts multi-char mail, and rejects trailing junk", () => {
  const editor = editing(["# ", "# example.com", "|pick|"]);
  press(editor, "Ctrl-k");
  const dialog = getEl(editor.element, "[role=dialog][aria-label=Link]");
  const initialHeadings = labelsIn(dialog, ".lines button");

  fillAddress(dialog, { value: "example.com", submit: false });
  const domainHeadings = labelsIn(dialog, ".lines button");

  const invalidTrailing = fillAddress(dialog, { value: "example.com!bad", submit: true }).getAttribute("aria-invalid");
  const validMail = fillAddress(dialog, { value: "alice@example.com", submit: true }).getAttribute("aria-invalid");

  expect(initialHeadings).toStrictEqual(["example.com"]);
  expect(domainHeadings).toStrictEqual([]);
  expect(invalidTrailing).toBe("true");
  expect(validMail).toBeNull();
  expect(spansOf(editor, 2)).toStrictEqual([["pick", "mailto:alice@example.com"]]);
});

test("[DOC-4] highlight stays active across multiple text nodes with the same colour", () => {
  const editor = editing(["|first", "second|"]);
  const swatch = getEl(editor.element, "[aria-label='Yellow highlight']");

  swatch.click();
  const pressedAcross = swatch.getAttribute("aria-pressed");
  press(editor, "Shift-Ctrl-h");
  const clearedAcross = swatch.getAttribute("aria-pressed");

  expect([pressedAcross, clearedAcross]).toStrictEqual(["true", "false"]);
});

const cellPosOf = (editor: Editor): number => {
  let found = -1;
  editor.view.state.doc.descendants((node, pos) => {
    if (found === -1 && node.type.name === "cell") found = pos;
  });
  return found;
};

test("[DOC-26] [DOC-9] [DOC-76] block selection scopes to a cell only when both ends share it, skips earlier blocks, and treats cell NodeSelection as table", () => {
  const plain = editing(["first", "|second|"]);
  press(plain, "Shift-Ctrl-e");
  expect([plain.view.state.doc.child(0).attrs.align, plain.view.state.doc.child(1).attrs.align]).toStrictEqual([null, "center"]);

  const tabled = editing(["|", "after"]);
  paste(tabled, { html: "<table><tr><td><p>one</p></td><td><p>two</p></td></tr></table>" });
  const onePos = posOf(tabled, "one");
  const twoPos = posOf(tabled, "two");
  const afterPos = posOf(tabled, "after");

  selectAndAlign(tabled, [onePos, twoPos + 1]);
  expect(tabled.view.state.doc.resolve(onePos).parent.attrs.align).toBeNull();

  selectAndAlign(tabled, [onePos, afterPos + 1]);
  expect(tabled.view.state.doc.resolve(onePos).parent.attrs.align).toBeNull();
  expect(tabled.view.state.doc.lastChild?.attrs.align).toBe("center");

  const cellPos = cellPosOf(tabled);
  tabled.view.dispatch(tabled.view.state.tr.setSelection(NodeSelection.create(tabled.view.state.doc, cellPos)));
  press(tabled, "Ctrl-d");
  const tableCount = Array.from({ length: tabled.view.state.doc.childCount }, (_, i) => tabled.view.state.doc.child(i).type.name).filter((name) => name === "table").length;
  expect(tableCount).toBe(2);
});

test("[PROSE-19] [DOC-21] [DOC-17] caret stays inside a table cell on reload, footnote jump targets the referencing block, and outside clicks are ignored", () => {
  const tabled = editing(["before", "|"]);
  paste(tabled, { html: "<table><tr><td><p>cell</p></td></tr></table>" });
  const cellPos = posOf(tabled, "cell");
  tabled.view.dispatch(tabled.view.state.tr.setSelection(TextSelection.create(tabled.view.state.doc, cellPos + 2)));
  reset(tabled);
  expect([tabled.view.state.selection.$from.parent.textContent, tabled.view.state.selection.$from.parentOffset]).toStrictEqual(["cell", 2]);

  const scroll = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
  const noted = editing(["first", "second|", "^ Note"]);
  paste(noted, { html: '<p><sup data-note="b3">1</sup></p>' });
  const back = getEl(noted.element, ".back");
  back.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  expect(scroll).toHaveBeenCalledTimes(1);
  expect(scroll.mock.instances[0]).toBe(box(noted).children[1]);
  expect(scroll).toHaveBeenLastCalledWith({ behavior: "smooth", block: "center" });

  noted.element.classList.add("checkbox");
  const outside = new MouseEvent("click", { bubbles: true, cancelable: true });
  box(noted).dispatchEvent(outside);
  noted.element.classList.remove("checkbox");
  expect(outside.defaultPrevented).toBe(false);
});
