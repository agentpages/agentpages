import { expect, test } from "vitest";
import { attrsOf, box, editing, idsIn, page, press, savedIn, selectAll, selectBlock, spansOf } from "../support/doc-editor.ts";

interface Case {
  from: string[];
  keys: string[];
  to: string[];
}

const run = ({ from, keys }: Case): string[] => {
  const editor = editing(from);
  keys.forEach((key) => {
    press(editor, key);
  });
  return page(editor);
};

test.each<[string, Case]>([
  ["starts a paragraph after a paragraph", { from: ["- x", "  a|"], keys: ["Enter"], to: ["- x", "  a", "  |"] }],
  ["starts a paragraph after a heading", { from: ["#### a|"], keys: ["Enter"], to: ["#### a", "|"] }],
  ["starts the next item of a list", { from: ["1. a", "  1. b|"], keys: ["Enter"], to: ["1. a", "  1. b", "  1. |"] }],
  ["starts a task that is not done after one that is", { from: ["[x] a|"], keys: ["Enter"], to: ["[x] a", "[ ] |"] }],
  ["goes on with a quote", { from: ["> a|"], keys: ["Enter"], to: ["> a", "> |"] }],
  ["starts the first block in an item that has some", { from: ["- a", "  - b|", "    1. c", "d"], keys: ["Enter"], to: ["- a", "  - b", "    1. |", "    1. c", "d"] }],
  ["starts a block that is not in the next one", { from: ["- a", "  - b|", "c"], keys: ["Enter"], to: ["- a", "  - b", "  - |", "c"] }],
  ["starts an item like the one it follows, not like the next", { from: ["- a|", "1. b"], keys: ["Enter"], to: ["- a", "- |", "1. b"] }],
  ["starts a block before one that is as deep", { from: ["- a|", "- b"], keys: ["Enter"], to: ["- a", "- |", "- b"] }],
  ["splits a heading", { from: ["a", "## b|c"], keys: ["Enter"], to: ["a", "## b", "## |c"] }],
  ["splits a task", { from: ["[x] b|c"], keys: ["Enter"], to: ["[x] b", "[ ] |c"] }],
  ["puts an empty paragraph before a heading", { from: ["a", "## |b"], keys: ["Enter"], to: ["a", "", "## |b"] }],
  ["puts an empty item before an item", { from: ["- |a"], keys: ["Enter"], to: ["- ", "- |a"] }],
  ["goes on after an empty paragraph", { from: ["|"], keys: ["Enter"], to: ["", "|"] }],
  ["replaces what is selected", { from: ["a|b", "c", "d|e"], keys: ["Enter"], to: ["a", "|e"] }],
  ["takes an empty item out of the item it is in", { from: ["- a", "  - b", "  - |"], keys: ["Enter"], to: ["- a", "  - b", "- |"] }],
  ["takes an empty paragraph out of the item it is in", { from: ["- a", "  |"], keys: ["Enter"], to: ["- a", "|"] }],
  ["makes an empty item a paragraph", { from: ["- a", "- |"], keys: ["Enter"], to: ["- a", "|"] }],
  ["makes an empty quote in an item a paragraph", { from: ["- a", "  > |"], keys: ["Enter"], to: ["- a", "  |"] }],
  ["makes an empty heading a paragraph", { from: ["## |"], keys: ["Enter"], to: ["|"] }],
  ["starts a line of code", { from: ["$ a|b\\n"], keys: ["Enter"], to: ["$ a\\n|b\\n"] }],
  ["starts a line at the end of code", { from: ["$ a|"], keys: ["Enter"], to: ["$ a\\n|"] }],
  ["leaves code after an empty line", { from: ["- a", "  $ b|", "c"], keys: ["Enter", "Enter"], to: ["- a", "  $ b", "  |", "c"] }],
  ["starts a line in empty code", { from: ["$ |"], keys: ["Enter"], to: ["$ \\n|"] }],
])("Enter %s", (_name, example) => {
  expect(run(example)).toStrictEqual(example.to);
});

test("Enter on a divider starts a paragraph after it, and Shift-Enter does nothing", () => {
  const editor = editing(["a", "  ---", "b"]);
  selectBlock(editor, 1);
  press(editor, "Shift-Enter");
  const still = page(editor);
  press(editor, "Enter");

  expect(still).toStrictEqual(["a", "  ---", "b"]);
  expect(page(editor)).toStrictEqual(["a", "  ---", "  |", "b"]);
});

test("a block that Enter splits or starts keeps its id, and the new one gets another", () => {
  const editors = [editing(["- a|"]), editing(["- a|b"]), editing(["- |a"])];
  editors.forEach((editor) => {
    press(editor, "Enter");
  });
  const ids = editors.map(idsIn);

  expect(ids.map((each) => each.indexOf("b1"))).toStrictEqual([0, 0, 1]);
  expect(ids.map((each) => each.filter((id) => /^[a-z][a-z2-9]{4}$/u.test(id)).length)).toStrictEqual([1, 1, 1]);
});

test.each<[string, Case]>([
  ["Shift-Enter breaks a line within a block", { from: ["- a|b"], keys: ["Shift-Enter"], to: ["- a\\n|b"] }],
  ["Backspace at the start of a heading makes it a paragraph", { from: ["a", "  # |b"], keys: ["Backspace"], to: ["a", "  |b"] }],
  ["Backspace at the start of a paragraph takes it out of the block it is in", { from: ["- a", "  |b"], keys: ["Backspace", "Backspace"], to: ["- a|b"] }],
  ["Backspace at the start of a paragraph in an item leaves it a paragraph", { from: ["- a", "  |b"], keys: ["Backspace"], to: ["- a", "|b"] }],
  ["Backspace after a divider removes it", { from: ["a", "---", "|b"], keys: ["Backspace"], to: ["a", "|b"] }],
  ["Backspace at the start of code makes it a paragraph", { from: ["a", "$ |b"], keys: ["Backspace"], to: ["a", "|b"] }],
  ["Backspace at the start of a paragraph joins it to the block before", { from: ["- a", "|b"], keys: ["Backspace"], to: ["- a|b"] }],
  ["Backspace within a block leaves it to the browser", { from: ["# a|b"], keys: ["Backspace"], to: ["# a|b"] }],
  ["Backspace removes what is selected", { from: ["# |a|b"], keys: ["Backspace"], to: ["# |b"] }],
  ["Tab nests blocks under the one before, with the blocks under them", { from: ["- a", "- |b", "- c|", "  - d", "- e", "  - f"], keys: ["Tab"], to: ["- a", "  - |b", "  - c|", "    - d", "- e", "  - f"] }],
  ["Tab nests all that is under the last block", { from: ["- a", "- b|", "  - c", "    - d"], keys: ["Tab"], to: ["- a", "  - b|", "    - c", "      - d"] }],
  ["Tab leaves what follows a paragraph, which holds nothing", { from: ["- a", "b|", "  - c"], keys: ["Tab"], to: ["- a", "  b|", "  - c"] }],
  ["Tab leaves the block after the selected one", { from: ["- a", "- b|", "- c"], keys: ["Tab"], to: ["- a", "  - b|", "- c"] }],
  ["Alt-Tab, Meta-Tab and Ctrl-Tab are not Tab", { from: ["a", "b|"], keys: ["Alt-Tab", "Meta-Tab", "Ctrl-Tab"], to: ["a", "b|"] }],
  ["Tab puts a paragraph into the item before", { from: ["- a", "b|"], keys: ["Tab"], to: ["- a", "  b|"] }],
  ["Tab does not nest the first block", { from: ["a|", "b"], keys: ["Tab"], to: ["a|", "b"] }],
  ["Tab does not nest a block twice under the one before", { from: ["- a", "  - b|"], keys: ["Tab"], to: ["- a", "  - b|"] }],
  ["Tab does not nest a paragraph in a paragraph", { from: ["a", "b|"], keys: ["Tab"], to: ["a", "b|"] }],
  ["Tab indents the selected lines of code, and Shift-Tab takes it back", { from: ["$ a\\n|b\\nc|"], keys: ["Tab", "Tab", "Shift-Tab"], to: ["$ a\\n\\t|b\\n\\tc|"] }],
  ["Tab indents only the lines that are selected", { from: ["$ |a\\nb|\\nc"], keys: ["Tab"], to: ["$ \\t|a\\n\\tb|\\nc"] }],
  ["Shift-Tab takes a tab, or up to two spaces, from the start of a line", { from: ["$ |  a\\n   b\\n c\\nd  e\\n\\t\\tf|"], keys: ["Shift-Tab"], to: ["$ |a\\n b\\nc\\nd  e\\n\\tf|"] }],
  ["Ctrl-Enter ticks all tasks when one is not done", { from: ["[x] |a", "[ ] b|"], keys: ["Ctrl-Enter"], to: ["[x] |a", "[x] b|"] }],
  ["Ctrl-Enter ticks a task, and unticks it", { from: ["[ ] a|"], keys: ["Ctrl-Enter"], to: ["[x] a|"] }],
  ["Ctrl-Enter unticks tasks that are done", { from: ["[x] |a", "b", "[x] c|"], keys: ["Ctrl-Enter"], to: ["[ ] |a", "b", "[ ] c|"] }],
  ["Ctrl-Alt-2 makes a heading, and then a paragraph again", { from: ["a|"], keys: ["Ctrl-Alt-2", "Ctrl-Alt-2", "Ctrl-Alt-5"], to: ["##### a|"] }],
  ["Ctrl-Alt-5 makes a heading one of another level", { from: ["## a|"], keys: ["Ctrl-Alt-5"], to: ["##### a|"] }],
  ["Ctrl-Alt-0 makes a heading a paragraph", { from: ["## a|"], keys: ["Ctrl-Alt-0"], to: ["a|"] }],
  ["Ctrl-Shift-7 makes a numbered list", { from: ["a|"], keys: ["Ctrl-Shift-7"], to: ["1. a|"] }],
  ["Ctrl-Shift-8 makes all that is selected a list when some is one", { from: ["|a", "- b|"], keys: ["Ctrl-Shift-8"], to: ["- |a", "- b|"] }],
  ["Ctrl-Shift-8 makes a list paragraphs, with a divider among them", { from: ["- |a", "---", "- b|"], keys: ["Ctrl-Shift-8"], to: ["|a", "---", "b|"] }],
  ["Ctrl-Shift-8 makes a list of what is selected", { from: ["|a", "1. b|"], keys: ["Ctrl-Shift-8"], to: ["- |a", "- b|"] }],
  ["Tab in code indents it", { from: ["a", "$ |b"], keys: ["Tab"], to: ["a", "$ \\t|b"] }],
  ["Shift-Tab takes blocks out of the one they are under", { from: ["- a", "  - |b", "    - c", "  - d"], keys: ["Shift-Tab"], to: ["- a", "- |b", "  - c", "  - d"] }],
  ["Shift-Tab leaves a block that is under none where it is", { from: ["a", "|b", "  c"], keys: ["Shift-Tab"], to: ["a", "|b", "  c"] }],
  ["Ctrl-a and Backspace empty a page", { from: ["# a", "b|"], keys: ["Ctrl-a", "Backspace"], to: ["|"] }],
  ["Ctrl-z undoes and Ctrl-y redoes", { from: ["# |a"], keys: ["Backspace", "Ctrl-z", "Ctrl-y"], to: ["|a"] }],
  ["Ctrl-z undoes", { from: ["# |a"], keys: ["Backspace", "Ctrl-z"], to: ["# |a"] }],
  ["Ctrl-Shift-z redoes", { from: ["# |a"], keys: ["Backspace", "Ctrl-z", "Ctrl-Shift-z"], to: ["|a"] }],
])("%s", (_name, example) => {
  expect(run(example)).toStrictEqual(example.to);
});

test("Tab in a first block changes nothing to save", () => {
  const editor = editing(["a|", "b"]);
  press(editor, "Tab");
  editor.flush();

  expect(editor.sent).toStrictEqual([]);
});

test("Enter replaces a page that is selected", () => {
  const editor = editing(["# a", "b"]);
  selectAll(editor);
  press(editor, "Enter");

  expect(page(editor)).toStrictEqual(["", "|"]);
});

test.each([["Ctrl-b", "bold"], ["Ctrl-i", "italic"], ["Ctrl-e", "code"], ["Ctrl-Shift-x", "strike"]])("%s makes what is selected %s, and then no longer", (key, mark) => {
  const editor = editing(["a|b|"]);
  press(editor, key);
  const marked = spansOf(editor, 0);
  press(editor, key);

  expect(marked).toStrictEqual([["a"], ["b", mark]]);
  expect(spansOf(editor, 0)).toStrictEqual([["ab"]]);
});

test("code has no style", () => {
  const editor = editing(["$ a|b|"]);
  press(editor, "Ctrl-b");

  expect(spansOf(editor, 0)).toStrictEqual([["ab"]]);
});

test.each(["Enter", "Shift-Enter", "Tab", "Shift-Tab"])("the browser does nothing else about %s", (key) => {
  expect(press(editing(["a|"]), key)).toBe(true);
});

test("the browser may do something about Ctrl-Enter where there is no task", () => {
  expect(press(editing(["a|"]), "Ctrl-Enter")).toBe(false);
});

test("Escape leaves the editor, so that Tab goes on from there", () => {
  const editor = editing(["a|"]);
  const [was, handled] = [document.activeElement, press(editor, "Escape")];

  expect([was, handled]).toStrictEqual([box(editor), true]);
  expect(document.activeElement).toBe(document.body);
});

test("an edit of the keys is saved", () => {
  const editor = editing(["- a", "- |b"]);
  press(editor, "Tab");
  press(editor, "Enter");

  expect(savedIn(editor)).toBe("a\n\nb");
  expect(attrsOf(editor, 2)).toMatchObject({ id: "b2", depth: 1, kind: "bullet" });
});
