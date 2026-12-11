import { FRAGMENT } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { attrsOf, box, editing, type Editor, idsIn, mounted, OK, others, page, press, reset, savedIn, selectBlock, told, type, write } from "../support/doc-editor.ts";

const textIn = (body: Y.XmlFragment, at: number): Y.XmlText => {
  const block = body.get(at);
  const text = block instanceof Y.XmlElement ? block.get(0) : undefined;
  if (!(text instanceof Y.XmlText)) throw new Error(`Block ${at} has no text.`);
  return text;
};

const answered = async ({ sent }: Editor): Promise<void> => {
  await sent.at(-1)?.answer(OK);
};

const failing = async ({ sent }: Editor, error: "InvalidParams" | "LimitExceeded" | "Forbidden"): Promise<void> => {
  await sent.at(-1)?.answer({ ok: false, fault: { kind: "failure", failure: { error, message: "", requestId: "", retryable: false } } });
};

test("[VIEW-2] the editor says which document it shows, and every block which it is", () => {
  const { element } = editing(["# a", "b", "  1. c", "---", "::d"]);
  const blocks = [...element.querySelectorAll<HTMLElement>("[data-agentpages-doc='body/main'] > [data-block]")];

  expect(blocks.map(({ localName, textContent, dataset }) => `${localName} ${dataset.block} ${textContent}`)).toStrictEqual(["h1 b1 a", "p b2 b", "li b3 c", "hr b4 ", "div b5 d"]);
});

test("each kind of block has an element of its own", () => {
  const { element } = editing(["# a", "## b", "### c", "#### d", "##### e", "###### f", "> g", "$ h", "[x] i", "j"]);

  expect([...element.querySelectorAll("[data-block]")].map(({ localName }) => localName)).toStrictEqual(["h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre", "li", "p"]);
});

test("a screen reader knows what the editor is", () => {
  const editor = editing(["a"]);

  expect(["role", "aria-multiline", "aria-label"].map((name) => box(editor).getAttribute(name))).toStrictEqual(["textbox", "true", "Document"]);
});

test("what is typed is saved, and what others write is shown", async () => {
  const editor = editing(["a|"]);
  await type(editor, "bc");
  others(editor, (body) => { textIn(body, 0).insert(0, "their "); });

  expect(page(editor)).toStrictEqual(["their abc|"]);
  expect(savedIn(editor)).toBe("their abc");
});

test("a page cannot be typed in until it was read", () => {
  const editor = mounted();
  const early = box(editor).getAttribute("contenteditable");
  reset(editor);

  expect([early, box(editor).getAttribute("contenteditable")]).toStrictEqual(["false", "true"]);
});

test("opening a document saves nothing, whatever is in it", () => {
  const editor = mounted();
  write(editor.stored.getXmlFragment(FRAGMENT), ["# a", "1. b", "::c", "---", "", "[x] d"]);
  editor.stored.getXmlFragment(FRAGMENT).push([new Y.XmlElement("textblock")]);
  reset(editor);
  editor.flush();
  editor.timers.advance(60_000);

  expect(page(editor)).toStrictEqual(["# |a", "1. b", "::c", "---", "", "[x] d", ""]);
  expect(editor.sent).toStrictEqual([]);
});

test("a document that does not exist is an empty page, which is saved once something is typed", async () => {
  const editor = mounted();
  editor.follower().reset(null);
  editor.flush();
  const [empty, sent] = [box(editor).matches('[data-empty="true"]'), editor.sent.length];
  editor.view.focus();
  await type(editor, "a");

  expect([empty, sent, box(editor).matches('[data-empty="true"]')]).toStrictEqual([true, 0, false]);
  expect(savedIn(editor)).toBe("a");
  expect(idsIn(editor)).toStrictEqual([expect.stringMatching(/^[a-z][a-z2-9]{4}$/u)]);
});

test.each([["# |"], ["- |"], ["  |"], ["---"]])("a page of %j alone is not empty", (line) => {
  expect(box(editing([line])).matches("[data-empty]")).toBe(false);
});

test("a page that others emptied can be typed in", async () => {
  const editor = editing(["a", "b|"]);
  others(editor, (body) => { body.delete(0, 2); });
  await Promise.resolve();
  const empty = page(editor);
  editor.view.focus();
  await type(editor, "c");

  expect(empty).toStrictEqual(["|"]);
  expect(savedIn(editor)).toBe("c");
});

test("a block that this editor does not know stays in the document, and nothing is typed until it goes", async () => {
  const editor = editing(["a|"]);
  const block = new Y.XmlElement("chart");
  others(editor, (body) => { body.push([block]); });
  await type(editor, "b");
  const telling = told(editor);
  editor.flush();
  others(editor, (body) => { body.delete(1, 1); });

  expect([page(editor), telling, told(editor)]).toStrictEqual([["a|"], "This page is newer than its editor. Reload to write.", ""]);
  expect(editor.sent).toStrictEqual([]);
});

test("undo takes back what the person did, and nothing that others did", async () => {
  const editor = editing(["a|", "b"]);
  await type(editor, "1");
  others(editor, (body) => { textIn(body, 1).insert(1, "2"); });
  press(editor, "Ctrl-z");
  const undone = page(editor);
  press(editor, "Ctrl-y");

  expect([undone, page(editor)]).toStrictEqual([["a|", "b2"], ["a1|", "b2"]]);
});

test("undo of a new block keeps what others wrote in it", async () => {
  const editor = editing(["a|"]);
  press(editor, "Enter");
  await type(editor, "b");
  savedIn(editor);
  others(editor, (body) => { textIn(body, 1).insert(1, "theirs"); });
  press(editor, "Ctrl-z");

  expect(page(editor).join()).toContain("theirs");
});

test("undo of the first words of a page leaves an empty page, and redo brings them back", async () => {
  const editor = mounted();
  editor.follower().reset(null);
  editor.view.focus();
  await type(editor, "ab");
  press(editor, "Ctrl-z");
  const undone = page(editor);
  press(editor, "Ctrl-y");

  expect([undone, page(editor)]).toStrictEqual([["|"], ["ab|"]]);
});

test("a block is made with the one text that everybody types in", () => {
  const editor = editing(["a|"]);
  press(editor, "Enter");
  savedIn(editor);

  expect(textIn(editor.stored.getXmlFragment(FRAGMENT), 1).length).toBe(0);
});

test("what others write waits while a person composes a character", async () => {
  const editor = editing(["a|"]);
  box(editor).dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
  others(editor, (body) => { textIn(body, 0).insert(0, "x"); });
  const during = page(editor);
  box(editor).dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
  editor.timers.advance(99);
  const right = page(editor);
  editor.timers.advance(1);

  expect([during, right, page(editor)]).toStrictEqual([["a|"], ["a|"], ["xa|"]]);
});

test("a click on the box of a task ticks it, and another unticks it", () => {
  const editor = editing(["a", "[ ] b|", "  [x] c"]);
  const click = (at: number): void => {
    editor.element.querySelectorAll(".checkbox")[at]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  };
  click(0);
  click(1);
  const ticked = page(editor);
  click(0);

  expect([ticked, page(editor)]).toStrictEqual([["a", "[x] b|", "  [ ] c"], ["a", "[ ] b|", "  [ ] c"]]);
  expect([...editor.element.querySelectorAll("[role=checkbox]")].map((each) => each.getAttribute("aria-checked"))).toStrictEqual(["false", "false"]);
});

test("a click on a word, or on a page that is read only, ticks nothing", async () => {
  const editor = editing(["[ ] b|"]);
  editor.element.querySelector("li > div")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const first = page(editor);
  await type(editor, "c");
  editor.flush();
  await failing(editor, "Forbidden");
  editor.element.querySelector(".checkbox")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));

  expect([first, page(editor)]).toStrictEqual([["[ ] b|"], ["[ ] bc|"]]);
});

test("a pending block can be removed, and shows what is coming", () => {
  const editor = editing(["a", "::Risks: what could slip"]);
  const shown = editor.element.querySelector("[data-kind=pending]")?.textContent;
  selectBlock(editor, 1);
  press(editor, "Backspace");

  expect([shown, page(editor)]).toStrictEqual(["Risks: what could slip", ["a|"]]);
});

/** The marker of every block, as CSS makes it from its attributes. */
const markersOf = (element: HTMLElement): string[] =>
  [...element.querySelectorAll("[data-block]")].map((block) => getComputedStyle(block).getPropertyValue("--marker").trim());

test("the items of a list have a marker for each depth, and count on their own at each", () => {
  const { element } = editing(["1. a", "  1. b", "    1. c", "      1. d", "- e", "  - f", "    - g", "      - h"]);
  const items = [...element.querySelectorAll("li")].map((item) => getComputedStyle(item));

  expect(markersOf(element)).toStrictEqual([
    'counter(at0, decimal) "."', 'counter(at1, lower-alpha) "."', 'counter(at2, lower-roman) "."', 'counter(at3, decimal) "."', '"•"', '"◦"', '"▪"', '"•"',
  ]);
  expect(items.map(({ counterReset }) => counterReset)).toStrictEqual(["at1 0", "at2 0", "at3 0", "at4 0", "at0 0 at1 0", "at1 0 at2 0", "at2 0 at3 0", "at3 0 at4 0"]);
  expect(items.map(({ counterIncrement }) => counterIncrement)).toStrictEqual(["at0 1", "at1 1", "at2 1", "at3 1", "none", "none", "none", "none"]);
});

test("a list counts from the number it starts at", async () => {
  const editor = editing(["- x", "  |a"]);
  await type(editor, "7. ");

  expect(attrsOf(editor, 1).start).toBe(7);
  expect(editor.element.querySelectorAll("li")[1]?.style.counterReset).toBe("at1 6 at2 0");
});

test("a person is told that a page loads only when it takes long", () => {
  const editor = mounted();
  editor.timers.advance(1999);
  const early = told(editor);
  editor.timers.advance(1);
  const late = told(editor);
  editor.follower().current(false);
  const failingNow = told(editor);
  reset(editor);

  expect([early, late, failingNow, told(editor)]).toStrictEqual(["", "Loading…", "Loading…", ""]);
});

test("a person is told that they are offline, and that a save takes long", async () => {
  const editor = editing(["a|"]);
  editor.follower().current(false);
  const offline = told(editor);
  editor.follower().current(true);
  await type(editor, "b");
  editor.timers.advance(2000);
  await answered(editor);
  const taking = editor.sent.length;

  expect([offline, taking, told(editor)]).toStrictEqual(["Offline, will save when reconnected", 1, ""]);
});

test("a person who types without a break is not told that it is being saved", async () => {
  const editor = editing(["a|"]);
  await type(editor, "b");
  editor.timers.advance(1500);
  await type(editor, "c");
  editor.timers.advance(1500);
  const soon = told(editor);
  editor.timers.advance(500);

  expect([soon, told(editor)]).toStrictEqual(["", "Saving…"]);
});

test.each(["LimitExceeded", "Forbidden"] as const)("after %s a page is read only, and keeps what was typed", async (error) => {
  const editor = editing(["a|"]);
  await type(editor, "b");
  editor.flush();
  await failing(editor, error);

  expect([told(editor), page(editor), box(editor).getAttribute("contenteditable")]).toStrictEqual(["Read only. Your last changes are not saved.", ["ab|"], "false"]);
});

test("a page that is read again keeps what was typed, and the caret", async () => {
  const editor = editing(["a", "b|c"]);
  await type(editor, "1");
  others({ ...editor, follower: () => ({ ...editor.follower(), merge: () => {} }) }, (body) => { textIn(body, 0).insert(1, "theirs"); });
  reset(editor);

  expect([page(editor), box(editor) === document.activeElement]).toStrictEqual([["atheirs", "b1|c"], true]);
  expect(savedIn(editor)).toBe("atheirs\nb1c");
});

test("a page that others deleted keeps the block the person typed in, and that alone", async () => {
  const editor = editing(["a", "# b|", "c"]);
  await type(editor, "1");
  editor.follower().reset(null);
  const { sent } = editor;
  editor.flush();
  const stored = new Y.Doc();
  sent.slice(-1).forEach(({ update }) => { Y.applyUpdate(stored, update); });

  expect(page(editor)).toStrictEqual(["# b1|"]);
  expect(stored.getXmlFragment(FRAGMENT).length).toBe(1);
});

test("a block that the Store cannot merge is put next to the one it was", async () => {
  const editor = editing(["a", "b|", "c"]);
  await type(editor, "1");
  editor.flush();
  await failing(editor, "InvalidParams");
  const asked = editor.asked();
  const rebuilt = new Y.Doc();
  write(rebuilt.getXmlFragment(FRAGMENT), ["a", "B"]);
  editor.follower().reset(Y.encodeStateAsUpdate(rebuilt));
  editor.flush();
  await answered(editor);

  expect([asked, page(editor)]).toStrictEqual([2, ["a", "B|", "b1"]]);
  expect(idsIn(editor)).toStrictEqual(["b1", "b2", "null"]);
  expect(editor.sent.length).toBe(2);
});

test("a save that fails again after the page was read again makes it read only", async () => {
  const editor = editing(["a|"]);
  await type(editor, "b");
  editor.flush();
  await failing(editor, "InvalidParams");
  const first = box(editor).getAttribute("contenteditable");
  reset(editor);
  editor.flush();
  await failing(editor, "InvalidParams");

  expect([first, box(editor).getAttribute("contenteditable"), editor.asked()]).toStrictEqual(["true", "false", 2]);
});
