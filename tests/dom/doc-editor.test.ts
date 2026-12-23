import { expect, test } from "vitest";
import * as Y from "yjs";
import { attrsOf, box, editing, type Editor, idsIn, madeAgain, mounted, others, page, press, refused, reset, savedIn, saving, selectBlock, told, type } from "../support/doc-editor.ts";
import { textAt, textIn } from "../support/body.ts";
import { write } from "../support/written.ts";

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
  others(editor, (body) => { textAt(body, 0).insert(0, "their "); });

  expect(page(editor)).toStrictEqual(["their abc|"]);
  expect(savedIn(editor)).toBe("their abc");
});

test("a page cannot be typed in until it was read", () => {
  const editor = mounted();
  const early = box(editor).getAttribute("contenteditable");
  reset(editor);

  expect([early, box(editor).getAttribute("contenteditable")]).toStrictEqual(["false", "true"]);
});

test("an editor that is closed leaves its element empty, and says nothing any more", () => {
  const editor = mounted();
  const line = editor.element.querySelector("[role=status]");
  editor.close();
  editor.timers.advance(60_000);

  expect([editor.element.childNodes.length, editor.view.isDestroyed, line?.textContent, editor.timers.waiting()]).toStrictEqual([0, true, "", 0]);
});

test("opening a document saves nothing, whatever is in it", () => {
  const editor = mounted();
  write(textIn(editor.stored), ["# a", "1. b", "::c", "---", "", "[x] d"]);
  const body = textIn(editor.stored);
  body.insertEmbed(body.length, new Y.Map([["type", "textblock"]]));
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

test("a page of two empty lines is not empty", () => {
  expect(box(editing(["", ""])).matches("[data-empty]")).toBe(false);
});

test("a page that others emptied can be typed in", async () => {
  const editor = editing(["a", "b|"]);
  others(editor, (body) => { body.delete(0, body.length); });
  await Promise.resolve();
  const empty = page(editor);
  editor.view.focus();
  await type(editor, "c");

  expect(empty).toStrictEqual(["|"]);
  expect(savedIn(editor)).toBe("c");
});

test("a block that this editor does not know stays in the document, and nothing is typed until it goes", async () => {
  const editor = editing(["a|"]);
  others(editor, (body) => { body.insertEmbed(body.length, new Y.Map([["type", "chart"]])); });
  await type(editor, "b");
  const telling = told(editor);
  editor.flush();
  others(editor, (body) => { body.delete(body.length - 1, 1); });

  expect([page(editor), telling, told(editor)]).toStrictEqual([["a|"], "This page is newer than its editor. Reload to write.", ""]);
  expect(editor.sent).toStrictEqual([]);
});

/** The page after an undo. */
const undo = (editor: Editor): string[] => {
  press(editor, "Ctrl-z");
  return page(editor);
};

test("a document that holds such a block when it is opened is not shown, and nothing can be typed", async () => {
  const editor = mounted();
  textIn(editor.stored).insertEmbed(0, new Y.Map([["type", "chart"]]));
  reset(editor);
  await type(editor, "b");

  expect([page(editor), told(editor)]).toStrictEqual([["|"], "This page is newer than its editor. Reload to write."]);
});

test("a page that is read again leaves the cursor, or the block that is selected, as it was", () => {
  const [typed, picked] = [editing(["a", "b|c", "d"]), editing(["a", "---", "b"])];
  selectBlock(picked, 1);
  for (const editor of [typed, picked]) reset(editor);

  expect([page(typed), picked.view.state.selection.toJSON()]).toStrictEqual([["a", "b|c", "d"], { type: "node", anchor: 3 }]);
});

test("a page that was deleted and made again leaves the cursor where it was, or at the start when a block was selected", () => {
  const [typed, picked] = [editing(["a", "b|c", "d"]), editing(["a", "---", "b"])];
  selectBlock(picked, 1);
  madeAgain(typed, ["a", "bc", "e"]);
  madeAgain(picked, ["a", "---", "c"]);

  expect([page(typed), page(picked)]).toStrictEqual([["a", "b|c", "e"], ["|a", "---", "c"]]);
});

test("the box of a task says what it is, and is no text", () => {
  const found = editing(["[ ] a"]).element.querySelector(".checkbox");

  expect(["aria-label", "contenteditable"].map((name) => found?.getAttribute(name))).toStrictEqual(["Done", "false"]);
});

test("what a person is told is said once, while it stays the same", async () => {
  const editor = editing(["a|"]);
  editor.follower().current(false);
  const said = editor.element.querySelector("[role=status]")?.firstChild;
  await type(editor, "b");

  expect([said?.textContent, editor.element.querySelector("[role=status]")?.firstChild === said]).toStrictEqual(["Offline, will save when reconnected", true]);
});

test("undo takes back what the person did, and nothing that others did", async () => {
  const editor = editing(["a|", "b"]);
  await type(editor, "1");
  others(editor, (body) => { textAt(body, 1).insert(1, "2"); });
  const undone = undo(editor);
  press(editor, "Ctrl-y");

  expect([undone, page(editor)]).toStrictEqual([["a|", "b2"], ["a1|", "b2"]]);
});

test("undo of a new block keeps what others wrote in it", async () => {
  const editor = editing(["a|"]);
  press(editor, "Enter");
  await type(editor, "b");
  savedIn(editor);
  others(editor, (body) => { textAt(body, 1).insert(1, "theirs"); });

  expect(undo(editor).join()).toContain("theirs");
});

test("undo of the first words of a page leaves an empty page, and redo brings them back", async () => {
  const editor = mounted();
  editor.follower().reset(null);
  editor.view.focus();
  await type(editor, "ab");
  const undone = undo(editor);
  press(editor, "Ctrl-Shift-z");

  expect(undone).toStrictEqual(["|"]);
  expect(page(editor)).toStrictEqual(["ab|"]);
});

test("a block is made with the one text that everybody types in", () => {
  const editor = editing(["a|"]);
  press(editor, "Enter");
  savedIn(editor);

  expect(textAt(textIn(editor.stored), 1).length).toBe(0);
});

test("what others write waits while a person composes a character", () => {
  const editor = editing(["a|"]);
  box(editor).dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
  others(editor, (body) => { textAt(body, 0).insert(0, "x"); });
  const during = page(editor);
  box(editor).dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
  editor.timers.advance(99);
  const right = page(editor);
  editor.timers.advance(1);

  expect([during, right, page(editor)]).toStrictEqual([["a|"], ["a|"], ["xa|"]]);
});

test("what others write while a person composes comes once, however often they compose", () => {
  const editor = editing(["a|"]);
  for (const letter of ["x", "y"]) {
    box(editor).dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    others(editor, (body) => { textAt(body, 0).insert(0, letter); });
    box(editor).dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
    editor.timers.advance(100);
  }

  expect(page(editor)).toStrictEqual(["yxa|"]);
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
  await refused(editor, "Forbidden");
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
  const items = [...element.querySelectorAll(".ProseMirror li")].map((item) => getComputedStyle(item));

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
  expect(editor.element.querySelectorAll<HTMLElement>(".ProseMirror li")[1]?.style.counterReset).toBe("at1 6 at2 0");
});

test("[LIVE-8] what the Store repaired of a save is said in the status line, each repair after the one before", async () => {
  const editor = await saving();
  const changes = [{ collection: "body", id: "main", revision: 1, document: null, notices: ["Dropped a link.", "Dropped a style."] }];
  await editor.sent.at(-1)?.answer({ ok: true, value: { seq: 1, at: "2026-01-01T00:00:00Z", by: { kind: "agent" }, opId: "op", changes } });

  expect(told(editor)).toBe("Dropped a link. Dropped a style.");
});
