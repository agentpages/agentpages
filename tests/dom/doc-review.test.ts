import { blocksIn, coversIn, schema } from "@agentpages/prose";
import { TextSelection } from "prosemirror-state";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import { commentIn, commentOnFirst, writeEdit } from "../support/body.ts";
import { caretAfter, click, posOf } from "../support/doc-caret.ts";
import { editingMarkdown } from "../support/doc-tables.ts";
import { suggesting } from "../support/suggesting.ts";
import { answered, editing, type Editor, others, page, press, savedIn, type } from "../support/doc-editor.ts";
import { hostThreads } from "../support/host-threads.ts";

test("[VIEW-10] the words of the open threads are shown, and those of the chosen one most", () => {
  const host = hostThreads();
  const editor = editing(["We ship on Friday"], { threads: host.threads });
  others(editor, (body) => { commentIn(body, ["t1", 12, 18]); commentIn(body, ["t2", 1, 3]); });
  host.tell({ open: ["t1"], selected: "t1" });

  expect([...editor.element.querySelectorAll(".thread")].map((span) => [span.textContent, span.className])).toStrictEqual([["Friday", "thread chosen"]]);
});

test("[VIEW-11] a person who comments on selected words tells the host of their letters, once they are saved", async () => {
  const host = hostThreads();
  const editor = editing(["We ship on |Friday|"], { threads: host.threads });
  host.tell({ open: [] });
  press(editor, "Ctrl-Alt-m");
  await answered(editor);

  expect(host.composed).toMatchObject([{ quote: "Friday", anchor: { chars: [expect.stringMatching(/^\w+\.\d+$/u), expect.stringMatching(/^\w+\.\d+$/u)] } }]);
});

test("[VIEW-11] a person cannot comment before the host shows threads", () => {
  const host = hostThreads();
  const editor = editing(["We ship on |Friday|"], { threads: host.threads });
  press(editor, "Ctrl-Alt-m");

  expect(host.composed).toStrictEqual([]);
});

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
