import { blocksIn, coversIn, schema } from "@agentpages/prose";
import { NodeSelection, TextSelection } from "prosemirror-state";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import { commentIn, commentOnFirst, writeEdit } from "../support/body.ts";
import { caretAfter, click, posOf } from "../support/doc-caret.ts";
import { editingMarkdown } from "../support/doc-tables.ts";
import { suggestedBy, suggesting } from "../support/suggesting.ts";
import { answered, editing, type Editor, others, page, press, savedIn, type } from "../support/doc-editor.ts";
import { hostThreads } from "../support/host-threads.ts";

test("[DOC-58] [VIEW-11] a person comments on the cell of the caret, from the menu of its row or with the keys", async () => {
  const host = hostThreads();
  const editor = editingMarkdown("| a | b |\n|---|---|\n| c | d |", { threads: host.threads });
  host.tell({ open: [] });
  caretAfter(editor, "d");
  click(editor, "Row menu");
  const icon = [...editor.element.ownerDocument.querySelectorAll("button[aria-label='Comment on the cell'] path")].map((path) => path.getAttribute("d"));
  click(editor, "Comment on the cell");
  press(editor, "Ctrl-Alt-m");
  await answered(editor);
  const [fromMenu, fromKeys] = host.composed;

  expect(fromMenu?.quote).toBe("d");
  expect(fromMenu?.anchor.chars[0]).toBe(fromMenu?.anchor.chars[1]);
  expect(fromKeys).toStrictEqual(fromMenu);
  expect(icon).toStrictEqual(["M4 4h12v9H9l-4 3v-3H4z"]);
});

/** An editor of "We ship", whose person suggests " soon" after that. */
const suggestingSoon = async (): Promise<Editor> => {
  const editor = await suggesting("We ship");
  caretAfter(editor, "ship");
  await type(editor, " soon");
  return editor;
};

/** What is marked as coming or going, and by whom. */
const markedIn = ({ element }: Editor): unknown[] => [...element.querySelectorAll<HTMLElement>("ins, del")].map(({ localName, textContent, dataset }) => [localName, textContent, dataset.by]);

const selectWords = (editor: Editor, words: string): void => {
  const { state } = editor.view;
  const from = posOf(editor, words);
  editor.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, from, from + words.length)));
};

test("[DOC-67] [DOC-69] a person who suggests sees what they type marked as theirs, and takes it back", async () => {
  const editor = await suggestingSoon();
  const marked = markedIn(editor);
  click(editor, "Reject all");

  expect(marked).toStrictEqual([["ins", " soon", "v1"]]);
  expect(page(editor)).toStrictEqual(["We ship|"]);
});

test("[DOC-67] a person who turns suggesting off changes the document itself again", async () => {
  const editor = await suggesting("We ship");
  const isPressed = (): (string | null)[] => [...editor.element.querySelectorAll("button")].filter(({ textContent }) => textContent === "Suggesting").map((button) => button.getAttribute("aria-pressed"));
  const on = isPressed();
  click(editor, "Suggesting");
  await answered(editor);
  caretAfter(editor, "ship");
  await type(editor, "s");

  expect([on, isPressed()]).toStrictEqual([["true"], ["false"]]);
  expect([editor.view.state.doc.textContent, editor.element.querySelector("ins")]).toStrictEqual(["We ships", null]);
});

test("[DOC-67] words that a person who suggests deletes stay, struck, and those they proposed themselves go", async () => {
  const editor = await suggesting("We ship on Friday");
  selectWords(editor, " on Friday");
  press(editor, "Backspace");
  const struck = markedIn(editor);
  await type(editor, "x");
  selectWords(editor, "x");
  press(editor, "Backspace");

  expect(struck).toStrictEqual([["del", " on Friday", "v1"]]);
  expect(markedIn(editor)).toStrictEqual(struck);
  expect(savedIn(editor)).toBe("We ship on Friday");
});

/** An editor of "We ship" whose person suggests, and strikes a letter from the caret after "sh", going back or on. */
const struckFromSh = async (side: -1 | 1): Promise<Editor> => {
  const editor = await suggesting("We ship");
  caretAfter(editor, "sh");
  const at = editor.view.state.selection.head;
  editor.view.dispatch(editor.view.state.tr.delete(Math.min(at, at + side), Math.max(at, at + side)));
  return editor;
};

test.each([
  { side: -1 as const, struck: "h", caret: "We s|hip" },
  { side: 1 as const, struck: "i", caret: "We shi|p" },
])("[DOC-67] a person who suggests has the caret before the letter they strike going back, and after it going on ($side)", async ({ side, struck, caret }) => {
  const editor = await struckFromSh(side);

  expect([page(editor), markedIn(editor)]).toStrictEqual([[caret], [["del", struck, "v1"]]]);
});

test("[DOC-67] [DOC-68] a picture that a person who suggests aligns stays selected", async () => {
  const editor = await suggesting('![A dot](file:dot "The dot")\n\nAfter');
  const { view } = editor;
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 0)));
  view.dispatch(view.state.tr.setNodeAttribute(0, "align", "center"));
  const { selection } = view.state;

  expect([selection instanceof NodeSelection, selection.from, view.state.doc.child(0).attrs.align]).toStrictEqual([true, 0, null]);
});

test("[DOC-67] [PROSE-36] a paragraph that a person who suggests splits has its letters once, and is one again when that is rejected", async () => {
  const editor = await suggesting("We ship");
  caretAfter(editor, "We");
  press(editor, "Enter");
  const split = savedIn(editor);
  await answered(editor);
  click(editor, "Reject all");

  expect(split).toBe("We\n ship");
  expect(savedIn(editor)).toBe("We ship");
});

test("[DOC-67] [DOC-68] [PROSE-37] a block that a person who suggests turns into another keeps its kind until that is accepted", async () => {
  const editor = await suggesting("Plan");
  caretAfter(editor, "Plan");
  press(editor, "Ctrl-Alt-1");
  const proposed = page(editor);
  click(editor, "Accept all");

  expect(proposed).toStrictEqual(["Plan|"]);
  expect(page(editor)).toStrictEqual(["# Plan|"]);
});

test("[DOC-67] letters typed into words someone suggests keep the styles the person chose for what they type next", () => {
  const editor = editingMarkdown("We ship");
  suggestedBy(editor, ["Ben", (edit) => edit.insert(8, schema.text(" soon"))]);
  const { view } = editor;
  const at = posOf(editor, "soon") + 2;
  view.dispatch(view.state.tr.insertText("x", at).setStoredMarks([schema.marks.bold.create()]));

  expect([view.state.doc.textContent, view.state.storedMarks?.map((mark) => mark.type.name)]).toStrictEqual(["We ship soxon", ["bold"]]);
});

test("[DOC-69] [DOC-70] the card at a suggestion says who made it, and lets its author withdraw it", async () => {
  const editor = await suggestingSoon();
  const card = document.querySelector("[role=dialog][aria-label=Suggestion]");
  const said = card?.querySelector("span")?.textContent;
  click(editor, "Withdraw");

  expect(said).toBe("You suggested");
  expect(page(editor)).toStrictEqual(["We ship|"]);
});

test("[DOC-67] [PROSE-34] words that another person moved go when their author undoes typing them, and come back as a suggestion", async () => {
  const editor = await suggestingSoon();
  savedIn(editor);
  await answered(editor);
  others(editor, (body) => {
    const edit = new Transform(schema.node("doc", null, blocksIn(body)));
    const block = edit.doc.child(0);
    writeEdit(body, edit.insert(block.nodeSize, schema.node("divider", { id: "line1" })).delete(0, block.nodeSize).insert(1, block));
  });
  press(editor, "Ctrl-z");
  const undone = [...page(editor), ...markedIn(editor)];
  press(editor, "Ctrl-y");

  expect(undone.join()).not.toContain("soon");
  expect(markedIn(editor)).toStrictEqual([["ins", " soon", "v1"]]);
});

test("[DOC-57] [PROSE-34] [PROSE-41] a thread on a block that a person split stays on it when they undo the split", async () => {
  const editor = editing(["one| two"]);
  press(editor, "Enter");
  savedIn(editor);
  await answered(editor);
  others(editor, (body) => { commentOnFirst(body, "t1"); });
  press(editor, "Ctrl-z");

  expect(editor.view.state.doc.children.map((node) => [node.textContent, coversIn(node).map(({ fields }) => String(fields.thread))])).toStrictEqual([["one two", ["t1"]]]);
});

test("[DOC-57] [PROSE-35] what a person types inside the words of a thread is on it, and at their ends not", async () => {
  const host = hostThreads();
  const editor = editing(["We ship on Fri|day"], { threads: host.threads });
  others(editor, (body) => { commentIn(body, ["t1", 12, 18]); });
  host.tell({ open: ["t1"] });
  await type(editor, "x");
  caretAfter(editor, "Frixday");
  await type(editor, "y");

  expect(page(editor)).toStrictEqual(["We ship on Frixdayy|"]);
  expect([...editor.element.querySelectorAll(".thread")].map(({ textContent }) => textContent)).toStrictEqual(["Frixday"]);
});
