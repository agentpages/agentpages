import { expect, test } from "vitest";
import { box, editing, mounted, page, press, told, type } from "../support/doc-editor.ts";
import { A, accept, failWith, land, list, saved, saving, typeIn, undone, write, writeUnseen } from "../support/doc-session.ts";

test("[VIEW-2] every block is an element that a person types in, and carries its collection and id", () => {
  const { element } = editing(["# a", "b", "  1. c", "---"]);
  const blocks = [...element.querySelectorAll<HTMLElement>("[contenteditable=true] > [data-agentpages-doc]")];

  expect(blocks.map(({ localName, textContent }) => `${localName} ${textContent}`)).toStrictEqual(["h1 a", "p b", "li c", "hr "]);
  expect(blocks.map((block) => block.dataset.agentpagesDoc)).toStrictEqual(["blocks/b1", "blocks/b2", "blocks/b3", "blocks/b4"]);
});

test("a screen reader knows what the editor is", () => {
  const editor = editing(["a"]);

  expect(["role", "aria-multiline", "aria-label"].map((name) => box(editor).getAttribute(name))).toStrictEqual(["textbox", "true", "Document"]);
});

test("what is typed is shown and saved, and so is what others write", async () => {
  const editor = editing(["a|"]);
  await type(editor, "bc");
  const sent = await saved(editor);
  write(editor, { id: "z", data: { parent: null, index: "z", kind: "paragraph", content: [{ text: "theirs" }] } });

  expect(sent).toStrictEqual(["put b1@1 abc"]);
  expect([...box(editor).children].map(({ textContent }) => textContent)).toStrictEqual(["abc", "theirs"]);
});

test("a page cannot be typed in until it was read", () => {
  const editor = mounted();
  const early = box(editor).getAttribute("contenteditable");
  writeUnseen(editor, A);
  list(editor);

  expect([early, box(editor).getAttribute("contenteditable")]).toStrictEqual(["false", "true"]);
});

test("a page without text says so, for its placeholder", async () => {
  const editor = editing(["|"]);
  write(editor, "b1");
  const empty = box(editor).matches('[data-empty="true"]');
  await type(editor, "a");

  expect([empty, box(editor).matches('[data-empty="true"]')]).toStrictEqual([true, false]);
});

/** The marker of every block, as CSS makes it from its attributes. */
const markersOf = (element: HTMLElement): string[] =>
  [...element.querySelectorAll("[data-agentpages-doc]")].map((block) => getComputedStyle(block).getPropertyValue("--marker").trim());

test("the items of a list have a marker for each depth, and count on their own at each", () => {
  const { element } = editing(["1. a", "  1. b", "    1. c", "      1. d", "- e", "  - f", "    - g", "      - h"], { maxTreeDepth: 3 });

  expect(markersOf(element)).toStrictEqual([
    'counter(at0, decimal) "."', 'counter(at1, lower-alpha) "."', 'counter(at2, lower-roman) "."', 'counter(at3, decimal) "."', '"•"', '"◦"', '"▪"', '"•"',
  ]);
  expect([...element.querySelectorAll("li")].map((item) => getComputedStyle(item).counterReset)).toStrictEqual(["at1 0", "at2 0", "at3 0", "at4 0", "at0 0 at1 0", "at1 0 at2 0", "at2 0 at3 0", "at3 0 at4 0"]);
  expect([...element.querySelectorAll("li")].map((item) => getComputedStyle(item).counterIncrement)).toStrictEqual(["at0 1", "at1 1", "at2 1", "at3 1", "none", "none", "none", "none"]);
  expect([...element.querySelectorAll("li")].map((item) => getComputedStyle(item).getPropertyValue("--depth").trim())).toStrictEqual(["0", "1", "2", "3", "0", "1", "2", "3"]);
});

test("a person is told that a page loads only when it takes long", () => {
  const editor = mounted();
  editor.timers.advance(1999);
  const early = told(editor);
  editor.timers.advance(1);
  const late = told(editor);
  editor.follower().current(false);
  const failing = told(editor);
  list(editor);

  expect([early, late, failing, told(editor)]).toStrictEqual(["", "Loading…", "Loading…", ""]);
});

test("a person is told that their text is being saved only when it takes long after they stop typing", async () => {
  const editor = editing(["a"]);
  editor.timers.advance(5000);
  typeIn(editor, ["b1", "1"]);
  editor.timers.advance(1999);
  typeIn(editor, ["b1", "2"]);
  editor.timers.advance(1999);
  const typing = told(editor);
  editor.timers.advance(1);
  const waiting = told(editor);
  land(editor);
  await accept(editor);
  await saved(editor);

  expect([typing, waiting, told(editor)]).toStrictEqual(["", "Saving…", ""]);
});

test("a person is told that they are offline, and may go on typing", () => {
  const editor = editing(["a"]);
  editor.follower().current(false);
  typeIn(editor, ["b1", "1"]);
  const offline = [told(editor), box(editor).getAttribute("contenteditable")];
  editor.follower().current(true);

  expect(offline).toStrictEqual(["Offline, will save when reconnected", "true"]);
  expect(told(editor)).toBe("");
});

test("a person who may not write is told, and their text stays", async () => {
  const editor = editing(["a"]);
  typeIn(editor, ["b1", "1"]);
  saving(editor);
  await failWith(editor, "Forbidden");
  press(editor, "Enter");

  expect(told(editor)).toBe("Read only. Your last changes are not saved.");
  expect(box(editor).getAttribute("contenteditable")).toBe("false");
  expect(page(editor)).toStrictEqual(["a1|"]);
});

const refusedIn = ({ element }: { element: HTMLElement }): string[] => [...element.querySelectorAll('[data-refused="true"]')].map(({ textContent }) => textContent);

test("text the Store refuses is marked, until it is taken", async () => {
  const editor = editing(["a", "b"], { maxDocumentBytes: 100 });
  typeIn(editor, ["b2", "c".repeat(100)]);
  saving(editor);
  const refused = [refusedIn(editor), told(editor)];
  undone(editor);
  await saved(editor);

  expect(refused).toStrictEqual([[`b${"c".repeat(100)}`], "The marked text cannot be saved. It may be too long."]);
  expect([refusedIn(editor), told(editor)]).toStrictEqual([[], ""]);
});

test("a person is told that their text was kept over that of another, for a while", () => {
  const editor = editing(["a"]);
  typeIn(editor, ["b1", "1"]);
  write(editor, { id: "b1", data: { parent: null, index: "a1", kind: "paragraph", content: [{ text: "theirs" }] } });
  const words = told(editor);
  editor.timers.advance(10_000);

  expect(words).toBe("Someone else changed this text too. Yours was kept.");
  expect(told(editor)).toBe("Saving…");
});

test("a person is told that the text they are in was deleted, unless they are elsewhere", () => {
  const [inside, outside] = [editing(["a", "b|"]), editing(["a", "b|"])];
  box(outside).blur();
  write(outside, "b2");
  box(inside).focus();
  write(inside, "b2");

  expect([told(inside), told(outside)]).toStrictEqual(["Someone else deleted the text you were in.", ""]);
});

test("the words change only when there are others to say", () => {
  const editor = editing(["a"]);
  editor.follower().current(false);
  const was = editor.element.querySelector("[role=status]")?.firstChild;
  typeIn(editor, ["b1", "1"]);

  expect(was).toBeInstanceOf(Text);
  expect(editor.element.querySelector("[role=status]")?.firstChild).toBe(was);
});

test("an editor that was closed does nothing about keys", () => {
  const editor = editing(["a|"]);
  const was = box(editor);
  editor.session.close();
  was.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));

  expect(page(editor)).toStrictEqual(["a|"]);
});

test("closing sends what is unsaved and empties the element", () => {
  const editor = editing(["a"]);
  typeIn(editor, ["b1", "1"]);
  editor.session.close();

  expect(editor.sent.length).toBe(1);
  expect(editor.element.childNodes.length).toBe(0);
  expect(editor.timers.waiting()).toBe(0);
});
