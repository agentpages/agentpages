import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test, vi } from "vitest";
import { textIn } from "../support/body.ts";
import { box, editing, mounted, others, press, reset, spansOf } from "../support/doc-editor.ts";
import { write } from "../support/written.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

const getEl = (root: ParentNode, selector: string): HTMLElement => {
  const found = root.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`Not found: ${selector}`);
  return found;
};

const getInput = (root: ParentNode): HTMLInputElement => {
  const found = root.querySelector<HTMLInputElement>("[aria-label='Address or heading']");
  if (found === null) throw new Error("Missing address input");
  return found;
};

const addLink = (view: ReturnType<typeof editing>["view"], spec: { from: number; to: number; href: string }): void => {
  const mark = view.state.schema.marks.link?.create({ href: spec.href });
  if (mark === undefined) throw new Error("No link mark");
  view.dispatch(view.state.tr.addMark(spec.from, spec.to, mark));
};

const putCaret = (editor: ReturnType<typeof editing>, pos: number): void => {
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, pos)));
};

test("[DOC-7] link popover displays external, mailto, heading, and deleted-heading names and follows them", () => {
  const editor = editing(["## Risks", "one two three four five six"]);
  addLink(editor.view, { from: 10, to: 13, href: "https://a.com/https://b" });
  addLink(editor.view, { from: 14, to: 17, href: "http://plain.org" });
  addLink(editor.view, { from: 18, to: 23, href: "mailto:x@y.io" });
  addLink(editor.view, { from: 24, to: 28, href: "#b1" });
  addLink(editor.view, { from: 29, to: 33, href: "#gone" });
  const dialog = getEl(editor.element, "[role=dialog][aria-label=Link]");

  putCaret(editor, 11);
  const httpsBtn = getEl(dialog, ".tools button");
  const httpsInfo = [dialog.hidden, httpsBtn.getAttribute("aria-label"), httpsBtn.title, getEl(httpsBtn, "path").getAttribute("d"), getEl(dialog, "[aria-label='Edit link']").title, getEl(dialog, "[aria-label='Edit link'] path").getAttribute("d"), getEl(dialog, "[aria-label='Remove link'] path").getAttribute("d")];
  httpsBtn.click();

  putCaret(editor, 15);
  const httpLabel = getEl(dialog, ".tools button").getAttribute("aria-label");
  putCaret(editor, 20);
  const mailLabel = getEl(dialog, ".tools button").getAttribute("aria-label");
  const scrolled = vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => {});
  putCaret(editor, 26);
  const headBtn = getEl(dialog, ".tools button");
  const headInfo = [headBtn.getAttribute("aria-label"), getEl(headBtn, "path").getAttribute("d")];
  headBtn.click();
  const jumpedToHeading = scrolled.mock.calls.length;
  putCaret(editor, 31);
  const goneLabel = getEl(dialog, ".tools button").getAttribute("aria-label");
  putCaret(editor, 35);
  const hiddenOutside = dialog.hidden;

  expect(httpsInfo).toStrictEqual([false, "a.com/https://b", "https://a.com/https://b", expect.stringContaining("M8 5H5"), "Edit link (Ctrl+K)", expect.stringContaining("M4 16l"), expect.stringContaining("M4 4l12 12")]);
  expect([editor.links, httpLabel, mailLabel, headInfo, jumpedToHeading, goneLabel, hiddenOutside]).toStrictEqual([["https://a.com/https://b"], "plain.org", "x@y.io", ["Risks", expect.stringContaining("M3 5h10")], 1, "A heading that is gone", true]);
});

test("[DOC-7] link popover edit button and read-only mode work cleanly", () => {
  const editor = editing(["|go| rest"]);
  addLink(editor.view, { from: 1, to: 3, href: "https://example.com" });
  putCaret(editor, 2);
  const dialog = getEl(editor.element, "[role=dialog][aria-label=Link]");
  getEl(dialog, "[aria-label='Edit link']").click();
  const editInput = getInput(dialog);
  const selectedLink = [editInput.value, editInput.selectionStart, editInput.selectionEnd, editInput.parentElement?.className, editor.view.state.selection.from, editor.view.state.selection.to, document.activeElement === editInput];
  dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  const afterEsc = [dialog.hidden, document.activeElement === box(editor)];

  const reader = mounted({ access: "read" });
  write(textIn(reader.stored), ["go rest"]);
  reset(reader);
  addLink(reader.view, { from: 1, to: 3, href: "https://example.com" });
  box(reader).focus();
  putCaret(reader, 2);
  const readerButtons = [...getEl(reader.element, "[role=dialog][aria-label=Link] .tools").querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));

  expect([selectedLink, afterEsc, readerButtons]).toStrictEqual([["https://example.com", 0, 19, "tools", 1, 3, true], [true, true], ["example.com"]]);
});

test("[DOC-7] link editor filters headings, caps at 6, submits heading on Enter, handles #heading edit and remove", () => {
  const editor = editing(["# ", "# One", "# Two", "# Three", "# Four", "# Five", "# Six", "# Seven", "Not heading", "|pick|"]);
  expect([press(editor, "k"), press(editor, "Meta-k")]).toStrictEqual([false, true]);
  const dialog = getEl(editor.element, "[role=dialog][aria-label=Link]");
  const input = getInput(dialog);
  const inputAttrs = [input.getAttribute("type"), input.placeholder, input.getAttribute("autocomplete"), input.getAttribute("spellcheck"), input.getAttribute("inputmode"), input.value];
  const initialCount = getEl(dialog, ".lines").children.length;
  const suggestionIcon = getEl(dialog, ".lines button path").getAttribute("d");
  const toolsNodesWhenNew = getEl(dialog, ".tools").childNodes.length;
  input.value = "https://example.com";
  input.dispatchEvent(new Event("input"));
  const clearedOnUrl = getEl(dialog, ".lines").children.length;
  input.value = "#Three";
  input.dispatchEvent(new Event("input"));
  const matchedHash = [...getEl(dialog, ".lines").querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));
  input.value = "#  THREE  ";
  input.dispatchEvent(new Event("input"));
  const matchedLabels = [...getEl(dialog, ".lines").querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));
  const nonEnter = new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true });
  input.dispatchEvent(nonEnter);
  const enterEvt = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
  input.dispatchEvent(enterEvt);
  const afterHeadingEnter = [dialog.hidden, spansOf(editor, 9)];

  putCaret(editor, editor.view.state.doc.content.size - 2);
  press(editor, "Ctrl-k");
  const headEditVal = getInput(dialog).value;
  const removeIcon = getEl(dialog, "[aria-label='Remove link'] path").getAttribute("d");
  getEl(dialog, "[aria-label='Remove link']").click();
  const afterRemove = [dialog.hidden, spansOf(editor, 9)];

  expect([inputAttrs, initialCount, suggestionIcon, toolsNodesWhenNew, clearedOnUrl, matchedHash, matchedLabels, nonEnter.defaultPrevented, enterEvt.defaultPrevented]).toStrictEqual([["text", "Paste an address or find a heading", "off", "false", "url", ""], 6, expect.stringContaining("M3 5h10"), 1, 0, ["Three"], ["Three"], false, true]);
  expect([afterHeadingEnter, headEditVal, removeIcon, afterRemove]).toStrictEqual([[true, [["pick", "#b4"]]], "", expect.stringContaining("M4 4l12 12"), [true, [["pick"]]]]);
});

test("[DOC-7] link popover hides on range selection or blur, preserves active edit on update, and follows Ctrl-click only", () => {
  const editor = editing(["|go| rest"]);
  addLink(editor.view, { from: 1, to: 3, href: "https://example.com" });
  const dialog = getEl(editor.element, "[role=dialog][aria-label=Link]");
  const hiddenOnRange = dialog.hidden;
  putCaret(editor, 2);
  const hiddenOnCaret = dialog.hidden;

  const anchor = getEl(box(editor), "a[href]");
  const plainClick = new MouseEvent("click", { bubbles: true, cancelable: true });
  anchor.dispatchEvent(plainClick);
  const ctrlClick = new MouseEvent("click", { ctrlKey: true, bubbles: true, cancelable: true });
  anchor.dispatchEvent(ctrlClick);

  box(editor).dispatchEvent(new FocusEvent("blur", { relatedTarget: dialog }));
  const hiddenOnFocusIntoDialog = dialog.hidden;
  box(editor).dispatchEvent(new FocusEvent("blur", { relatedTarget: document.body }));
  const hiddenOnBlurOut = dialog.hidden;

  box(editor).focus();
  putCaret(editor, 2);
  press(editor, "Ctrl-k");
  const input = getInput(dialog);
  input.focus();
  others(editor, (body) => { body.insert(body.length, "!"); });
  const stillEditingAfterUpdate = [dialog.hidden, dialog.contains(input)];
  dialog.dispatchEvent(new FocusEvent("focusout", { relatedTarget: document.body }));
  const hiddenOnFocusOut = dialog.hidden;
  input.blur();
  box(editor).blur();
  putCaret(editor, 2);
  const hiddenWhenUnfocused = dialog.hidden;
  const dialogRemoved = vi.spyOn(dialog, "remove");
  editor.close();

  expect([hiddenOnRange, hiddenOnCaret, plainClick.defaultPrevented, ctrlClick.defaultPrevented, editor.links, hiddenOnFocusIntoDialog, hiddenOnBlurOut, stillEditingAfterUpdate, hiddenOnFocusOut, hiddenWhenUnfocused, dialogRemoved.mock.calls.length]).toStrictEqual([true, false, false, true, ["https://example.com"], false, true, [false, true], true, true, 1]);
});
