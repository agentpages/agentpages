import { expect, test } from "vitest";
import { attrsOf, editing, type Editor, idsIn, others, page, press, savedIn, spansOf, type } from "../support/doc-editor.ts";

/** An editor after something was typed at the start of a paragraph in an item. */
const typedInItem = async (typed: string): Promise<Editor> => {
  const editor = editing(["- a", "  |x"]);
  await type(editor, typed);
  return editor;
};

test.each([
  ["# ", "# |x"],
  ["## ", "## |x"],
  ["### ", "### |x"],
  ["###### ", "###### |x"],
  ["+ ", "- |x"],
  ["2) ", "1. |x"],
  ["[] ", "[ ] |x"],
  ["[ ] ", "[ ] |x"],
  ["[x] ", "[x] |x"],
  ["- ", "- |x"],
  ["* ", "- |x"],
  ["1. ", "1. |x"],
  ["20. ", "1. |x"],
  ["> ", "> |x"],
  ["```", "$ |x"],
])("typing %j at the start of a paragraph makes it another block, the same one in the same place", async (typed, line) => {
  const editor = await typedInItem(typed);

  expect(page(editor)).toStrictEqual(["- a", `  ${line}`]);
  expect(attrsOf(editor, 1)).toMatchObject({ id: "b2", depth: 1, language: "" });
  expect(savedIn(editor)).toBe("a\nx");
});

test.each(["---", "—-"])("typing %s puts a divider before the paragraph", async (typed) => {
  const editor = await typedInItem(typed);

  expect(page(editor)).toStrictEqual(["- a", "  ---", "  |x"]);
  expect(idsIn(editor)).toMatchObject({ length: 3, 0: "b1", 2: "b2" });
});

test.each([
  ["x|", "# ", "x# |"],
  ["|", "####### ", "####### |"],
  ["|", "a. ", "a. |"],
  ["x|", "---", "x---|"],
  ["x|", "```", "x```|"],
  ["x|", "> ", "x> |"],
  ["x|", "- ", "x- |"],
  ["x|", "1. ", "x1. |"],
  ["# |", "> ", "# > |"],
  ["- |", "# ", "- # |"],
  ["- |", "---", "- ---|"],
  ["x|", "[ ] ", "x[ ] |"],
  ["x|", "[x] ", "x[x] |"],
  ["$ |", "# ", "$ # |"],
])("in %j, %j is only text", async (from, ...[typed, to]) => {
  const editor = editing(["a", from]);
  await type(editor, typed);

  expect(page(editor)).toStrictEqual(["a", to]);
});

test.each(["# ", "1. ", "> ", "- ", "[ ] ", "[x] ", "**b**", "*b*", "~~b~~", "`b`", "https://a.test "])("%j that was brought back stays text, whatever is typed after it", async (typed) => {
  const editor = editing(["a", "|"]);
  await type(editor, typed);
  press(editor, "Backspace");
  await type(editor, "x");

  expect([attrsOf(editor, 1).kind, spansOf(editor, 1)]).toStrictEqual(["paragraph", [[`${typed}x`]]]);
});

test.each(["```", "\u2014-"])("%s that was there before stays text, whatever is typed after it", async (text) => {
  const editor = editing(["a", `${text}|`]);
  await type(editor, "x");

  expect(page(editor)).toStrictEqual(["a", `${text}x|`]);
});

test("Backspace right after that brings back what was typed, and then it is only text", async () => {
  const editor = editing(["a", "|"]);
  await type(editor, "- ");
  press(editor, "Backspace");
  const back = page(editor);
  await type(editor, "x");

  expect(back).toStrictEqual(["a", "- |"]);
  expect([attrsOf(editor, 1).kind, spansOf(editor, 1)]).toStrictEqual(["paragraph", [["- x"]]]);
});

test.each<[string, string[], number | null]>([
  ["1. ", ["a", "|"], null],
  ["7. ", ["a", "|"], 7],
  ["12. ", ["a", "|"], 12],
  ["7. ", ["1. a", "  |"], 7],
  ["7. ", ["1. a", "|"], null],
])("%j in %j starts a list at the number typed, unless it goes on with one", async (typed, ...[from, start]) => {
  const editor = editing(from);
  await type(editor, typed);

  expect(attrsOf(editor, 1)).toMatchObject({ kind: "ordered", start });
});

test("a box typed in a bullet makes it a task", async () => {
  const editor = editing(["- |a"]);
  await type(editor, "[ ] ");

  expect(page(editor)).toStrictEqual(["[ ] |a"]);
});

test.each<[string, string[][]]>([
  ["a **b c** d", [["a "], ["b c", "bold"], [" d"]]],
  ["**bold words** d", [["bold words", "bold"], [" d"]]],
  ["*slanted words* d", [["slanted words", "italic"], [" d"]]],
  ["~~struck words~~ d", [["struck words", "strike"], [" d"]]],
  ["http://a.test d", [["http://a.test", "http://a.test"], [" d"]]],
  ["__b__ d", [["b", "bold"], [" d"]]],
  ["a *b* d", [["a "], ["b", "italic"], [" d"]]],
  ["a _b_ d", [["a "], ["b", "italic"], [" d"]]],
  ["a ~~b~~ d", [["a "], ["b", "strike"], [" d"]]],
  ["a `b * c*` d", [["a "], ["b * c*", "code"], [" d"]]],
  ["2 * 3 * 4", [["2 * 3 * 4"]]],
  ["a_b_c", [["a_b_c"]]],
  ["see https://a.test/b. d", [["see "], ["https://a.test/b", "https://a.test/b"], [". d"]]],
  ["https:// d", [["https:// d"]]],
])("typing %j in a paragraph styles words", async (typed, spans) => {
  const editor = editing(["|"]);
  await type(editor, typed);

  expect(spansOf(editor, 0)).toStrictEqual(spans);
});

test("nothing typed in code is a sign", async () => {
  const editor = editing(["$ |"]);
  await type(editor, "**b** https://a.test ");

  expect(spansOf(editor, 0)).toStrictEqual([["**b** https://a.test "]]);
});

test("letters that no block held get a block of their own once the person types in them", () => {
  const editor = editing(["---"]);
  others(editor, (text) => { text.insert(0, "ab"); });
  editor.view.dispatch(editor.view.state.tr.insertText("c", 3));
  editor.flush();

  expect(page(editor).map((line) => line.replaceAll("|", ""))).toStrictEqual(["abc", "---"]);
  expect(idsIn(editor)).toStrictEqual([expect.stringMatching(/^[a-z][a-z2-9]{4}$/u), "b1"]);
  expect(savedIn(editor)).toBe("abc\n");
});
