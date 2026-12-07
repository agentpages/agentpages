import { expect, test } from "vitest";
import { box, editing, idsIn, page, press, selectAll, selectBlock } from "../support/doc-editor.ts";
import { blockIn, saved } from "../support/doc-session.ts";

interface Case {
  from: string[];
  keys: string[];
  to: string[];
}

const run = ({ from, keys }: Case): string[] => {
  const editor = editing(from, { maxTreeDepth: 3 });
  keys.forEach((key) => {
    press(editor, key);
  });
  return page(editor);
};

test.each<[string, Case]>([
  ["starts a paragraph after a paragraph", { from: ["", "  a|"], keys: ["Enter"], to: ["", "  a", "  |"] }],
  ["starts a paragraph after a heading", { from: ["# a|"], keys: ["Enter"], to: ["# a", "|"] }],
  ["starts the next item of a list", { from: ["1. a", "  1. b|"], keys: ["Enter"], to: ["1. a", "  1. b", "  1. |"] }],
  ["goes on with a quote", { from: ["> a|"], keys: ["Enter"], to: ["> a", "> |"] }],
  ["starts the first block under a block that has some", { from: ["a", "  - b|", "    - c", "d"], keys: ["Enter"], to: ["a", "  - b", "    - |", "    - c", "d"] }],
  ["starts a block that is not under the next one", { from: ["- a", "  - b|", "c"], keys: ["Enter"], to: ["- a", "  - b", "  - |", "c"] }],
  ["starts a block before one that is as deep", { from: ["- a|", "- b"], keys: ["Enter"], to: ["- a", "- |", "- b"] }],
  ["splits a block", { from: ["a", "  ## b|c", "    d"], keys: ["Enter"], to: ["a", "  ## b", "  ## |c", "    d"] }],
  ["puts an empty paragraph before a heading", { from: ["a", "  ## |b"], keys: ["Enter"], to: ["a", "  ", "  ## |b"] }],
  ["puts an empty item before an item", { from: ["- |a"], keys: ["Enter"], to: ["- ", "- |a"] }],
  ["goes on after an empty paragraph", { from: ["|"], keys: ["Enter"], to: ["", "|"] }],
  ["replaces what is selected", { from: ["a|b", "c", "d|e"], keys: ["Enter"], to: ["a", "|e"] }],
  ["takes an empty item out of the item it is under", { from: ["- a", "  - b", "  - |"], keys: ["Enter"], to: ["- a", "  - b", "- |"] }],
  ["makes an empty item under a heading a paragraph there", { from: ["# a", "  - b", "  - |"], keys: ["Enter"], to: ["# a", "  - b", "  |"] }],
  ["makes an empty item of no block a paragraph", { from: ["- a", "- |"], keys: ["Enter"], to: ["- a", "|"] }],
  ["makes an empty quote under an item a paragraph", { from: ["- a", "  > |"], keys: ["Enter"], to: ["- a", "  |"] }],
  ["makes an empty heading a paragraph", { from: ["## |"], keys: ["Enter"], to: ["|"] }],
  ["starts a line of code", { from: ["$ a|b\\n"], keys: ["Enter"], to: ["$ a\\n|b\\n"] }],
  ["starts a line at the end of code", { from: ["$ a|"], keys: ["Enter"], to: ["$ a\\n|"] }],
  ["leaves code after an empty line", { from: ["a", "  $ b|", "c"], keys: ["Enter", "Enter"], to: ["a", "  $ b", "  |", "c"] }],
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
  const [end, middle, start] = [editing(["- a|"]), editing(["- a|b"]), editing(["- |a"])];
  [end, middle, start].forEach((editor) => {
    press(editor, "Enter");
  });

  expect([end, middle, start].map(idsIn)).toStrictEqual([["b1", "new-1"], ["b1", "new-1"], ["new-1", "b1"]]);
});

test.each<[string, Case]>([
  ["Shift-Enter breaks a line within a block", { from: ["- a|b"], keys: ["Shift-Enter"], to: ["- a\\n|b"] }],
  ["Backspace at the start of a heading makes it a paragraph", { from: ["a", "  # |b"], keys: ["Backspace"], to: ["a", "  |b"] }],
  ["Backspace at the start of code makes it a paragraph", { from: ["a", "$ |b"], keys: ["Backspace"], to: ["a", "|b"] }],
  ["Backspace at the start of a paragraph joins it to the block before", { from: ["- a", "|b"], keys: ["Backspace"], to: ["- a|b"] }],
  ["Backspace within a block leaves it to the browser", { from: ["# a|b"], keys: ["Backspace"], to: ["# a|b"] }],
  ["Backspace removes what is selected", { from: ["# |a|b"], keys: ["Backspace"], to: ["# |b"] }],
  ["Tab nests blocks under the one before, with the blocks under them", { from: ["- a", "- |b", "- c|", "  - d", "- e", "  - f"], keys: ["Tab"], to: ["- a", "  - |b", "  - c|", "    - d", "- e", "  - f"] }],
  ["Tab leaves the block after the selected one", { from: ["a", "b|", "c"], keys: ["Tab"], to: ["a", "  b|", "c"] }],
  ["Alt-Tab, Meta-Tab and Ctrl-Tab are not Tab", { from: ["a", "b|"], keys: ["Alt-Tab", "Meta-Tab", "Ctrl-Tab"], to: ["a", "b|"] }],
  ["Tab nests the last block of a page", { from: ["a", "b|"], keys: ["Tab"], to: ["a", "  b|"] }],
  ["Tab does not nest the first block", { from: ["a|", "b"], keys: ["Tab"], to: ["a|", "b"] }],
  ["Tab does not nest a block twice under the one before", { from: ["a", "  b|"], keys: ["Tab"], to: ["a", "  b|"] }],
  ["Tab nests a block as deep as the Store takes", { from: ["a", "  b", "    c", "    d|"], keys: ["Tab"], to: ["a", "  b", "    c", "      d|"] }],
  ["Tab leaves blocks that would be too deep where they are", { from: ["a", "  b", "    c", "    |d", "      e"], keys: ["Tab"], to: ["a", "  b", "    c", "    |d", "      e"] }],
  ["Tab in code indents it", { from: ["a", "$ |b"], keys: ["Tab"], to: ["a", "$ \\t|b"] }],
  ["Shift-Tab takes blocks out of the one they are under", { from: ["- a", "  - |b", "    - c", "  - d"], keys: ["Shift-Tab"], to: ["- a", "- |b", "  - c", "  - d"] }],
  ["Shift-Tab leaves a block that is under none where it is", { from: ["a", "|b", "  c"], keys: ["Shift-Tab"], to: ["a", "|b", "c"] }],
  ["Ctrl-a and Backspace empty a page", { from: ["# a", "b|"], keys: ["Ctrl-a", "Backspace"], to: ["|"] }],
  ["Ctrl-z undoes and Ctrl-y redoes", { from: ["# |a"], keys: ["Backspace", "Ctrl-z", "Ctrl-y"], to: ["|a"] }],
  ["Ctrl-z undoes", { from: ["# |a"], keys: ["Backspace", "Ctrl-z"], to: ["# |a"] }],
  ["Ctrl-Shift-z redoes", { from: ["# |a"], keys: ["Backspace", "Ctrl-z", "Ctrl-Shift-z"], to: ["|a"] }],
])("%s", (_name, example) => {
  expect(run(example)).toStrictEqual(example.to);
});

test.each([[["a|", "b"]], [["a", "  b|"]]])("Tab in %j changes nothing to save", (from) => {
  const editor = editing(from);
  press(editor, "Tab");

  expect(editor.status().saved).toBe(true);
});

test("Enter replaces a page that is selected", () => {
  const editor = editing(["# a", "b"]);
  selectAll(editor);
  press(editor, "Enter");

  expect(page(editor)).toStrictEqual(["", "|"]);
});

test.each([["Ctrl-b", "bold"], ["Ctrl-i", "italic"], ["Ctrl-e", "code"]])("%s makes what is selected %s, and then no longer", async (key, mark) => {
  const editor = editing(["a|b|"]);
  press(editor, key);
  const marked = blockIn(editor, "b1")?.data.content;
  press(editor, key);

  expect(marked).toStrictEqual([{ text: "a" }, { text: "b", [mark]: true }]);
  expect(blockIn(editor, "b1")?.data.content).toStrictEqual([{ text: "ab" }]);
  expect(await saved(editor)).toStrictEqual([]);
});

test.each(["Enter", "Shift-Enter", "Tab", "Shift-Tab"])("the browser does nothing else about %s", (key) => {
  expect(press(editing(["a|"]), key)).toBe(true);
});

test("Escape leaves the editor, so that Tab goes on from there", () => {
  const editor = editing(["a|"]);
  const [was, handled] = [document.activeElement, press(editor, "Escape")];

  expect([was, handled]).toStrictEqual([box(editor), true]);
  expect(document.activeElement).toBe(document.body);
});

test("an edit of the keys is saved", async () => {
  const editor = editing(["a", "|b"]);
  press(editor, "Tab");
  press(editor, "Enter");

  expect(await saved(editor)).toStrictEqual(["put new-1@0 ", "put b2@1 b"]);
});
