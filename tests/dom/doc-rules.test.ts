import { expect, test } from "vitest";
import { editing, idsIn, page, press, type } from "../support/doc-editor.ts";
import { blockIn, saved } from "../support/doc-session.ts";

test.each([
  ["# ", "# |x"],
  ["## ", "## |x"],
  ["### ", "### |x"],
  ["- ", "- |x"],
  ["* ", "- |x"],
  ["1. ", "1. |x"],
  ["20. ", "1. |x"],
  ["> ", "> |x"],
  ["```", "$ |x"],
])("typing %j at the start of a paragraph makes it another block, the same one in the same place", async (typed, line) => {
  const editor = editing(["a", "  |x"]);
  const was = blockIn(editor, "b2")?.data;
  await type(editor, typed);

  expect(page(editor)).toStrictEqual(["a", `  ${line}`]);
  expect(blockIn(editor, "b2")?.data).toMatchObject({ parent: was?.parent, index: was?.index });
  expect(await saved(editor)).toStrictEqual(["put b2@1 x"]);
});

test.each(["---", "—-"])("typing %s puts a divider before the paragraph", async (typed) => {
  const editor = editing(["a", "  |x"]);
  await type(editor, typed);

  expect(page(editor)).toStrictEqual(["a", "  ---", "  |x"]);
  expect(idsIn(editor)).toStrictEqual(["b1", "new-1", "b2"]);
});

test.each([
  ["x|", "# ", "x# |"],
  ["|", "#### ", "#### |"],
  ["|", "a. ", "a. |"],
  ["x|", "---", "x---|"],
  ["x|", "```", "x```|"],
  ["x|", "> ", "x> |"],
  ["x|", "- ", "x- |"],
  ["x|", "1. ", "x1. |"],
  ["# |", "> ", "# > |"],
  ["- |", "# ", "- # |"],
  ["$ |", "# ", "$ # |"],
])("in %j, %j is only text", async (from, ...[typed, to]) => {
  const editor = editing(["a", from]);
  await type(editor, typed);

  expect(page(editor)).toStrictEqual(["a", to]);
});

test.each(["# ", "1. ", "> ", "- "])("%j that was brought back stays text, whatever is typed after it", async (typed) => {
  const editor = editing(["a", "|"]);
  await type(editor, typed);
  press(editor, "Backspace");
  await type(editor, "x");

  expect(blockIn(editor, "b2")?.data).toMatchObject({ kind: "paragraph", content: [{ text: `${typed}x` }] });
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
  expect(blockIn(editor, "b2")?.data).toMatchObject({ kind: "paragraph", content: [{ text: "- x" }] });
});
