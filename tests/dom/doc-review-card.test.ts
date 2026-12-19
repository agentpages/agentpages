import { schema } from "@agentpages/prose";
import { NodeSelection } from "prosemirror-state";
import { expect, test, vi } from "vitest";
import { commentIn, writeEdit } from "../support/body.ts";
import { caretAfter } from "../support/doc-caret.ts";
import { others } from "../support/doc-editor.ts";
import { editingMarkdown } from "../support/doc-tables.ts";
import { pointer } from "../support/screen.ts";
import { docOf } from "../support/suggested.ts";
import { suggestedBy } from "../support/suggesting.ts";

/** What the card at the caret says, or null while it is hidden. */
const cardSays = (): string | null => {
  const card = document.querySelector<HTMLElement>("[role=dialog][aria-label=Suggestion]");
  return card?.hidden === false ? (card.querySelector("span")?.textContent ?? null) : null;
};

test.each([
  ["Ben", "Ben suggested"],
  [undefined, "Someone suggested"],
])("[DOC-69] the card at words that someone else suggested names them as they named themselves (%s)", (name, said) => {
  const editor = editingMarkdown("We ship");
  suggestedBy(editor, [name, (edit) => edit.insert(8, schema.text(" soon"))]);
  caretAfter(editor, "so");

  expect(cardSays()).toBe(said);
});

test("[DOC-69] [DOC-68] the card in a block that someone suggested to be another kind says so, wherever the caret is in it", () => {
  const editor = editingMarkdown("Plan");
  suggestedBy(editor, ["Ben", (edit) => edit.setNodeAttribute(0, "kind", "heading")]);
  caretAfter(editor, "Pl");

  expect(cardSays()).toBe("Ben suggested another kind of block");
});

test("[DOC-69] the card of a selected block is of what someone suggested of it", () => {
  const editor = editingMarkdown('![A dot](file:dot "The dot")\n\nAfter');
  suggestedBy(editor, ["Ben", (edit) => edit.delete(0, edit.doc.child(0).nodeSize)]);
  editor.view.dispatch(editor.view.state.tr.setSelection(NodeSelection.create(editor.view.state.doc, 0)));

  expect(cardSays()).toBe("Ben suggested");
});

test("[DOC-69] words with a thread on them show no card", () => {
  const editor = editingMarkdown("We ship");
  others(editor, (body) => { commentIn(body, ["t1", 1, 7]); });
  caretAfter(editor, "sh");

  expect(cardSays()).toBeNull();
});

test("[DOC-67] [DOC-68] the bar above the document says how many suggestions there are, and lets a person decide on them only when there are some", () => {
  const editor = editingMarkdown("We ship");
  const bar = (): string | null | undefined => editor.element.ownerDocument.querySelector<HTMLElement>("[role=toolbar][aria-label=Review] > span:not([hidden])")?.textContent;
  const before = bar();
  suggestedBy(editor, ["Ben", (edit) => edit.insert(8, schema.text(" soon"))]);

  const spoken = [...editor.element.ownerDocument.querySelectorAll("[role=toolbar][aria-label=Review] [aria-live=polite]")].map(({ textContent }) => textContent);

  expect([before, bar(), spoken]).toStrictEqual([undefined, "1 suggestionAccept allReject all", ["1 suggestion"]]);
});

test.each([
  { name: "align", value: "right", said: "Ben suggested align “right”" },
  { name: "depth", value: 1, said: "Ben suggested depth 1" },
  { name: "align", value: null, said: "Ben suggested align none" },
])("[DOC-69] [DOC-68] the card of a block that someone suggested to set $name to $value says what to", ({ name, value, said }) => {
  const editor = editingMarkdown("Plan");
  others(editor, (body) => { writeEdit(body, docOf(body).setNodeAttribute(0, "align", "center")); });
  suggestedBy(editor, ["Ben", (edit) => edit.setNodeAttribute(0, name, value)]);
  caretAfter(editor, "Pl");

  expect(cardSays()).toBe(said);
});

/** Where the card at a suggestion stands, with the caret 300 down the screen, on a screen with a mouse or a phone's. */
const cardTopWith = (isCoarse: boolean): number => {
  pointer.isCoarse = isCoarse;
  const editor = editingMarkdown("We ship");
  vi.spyOn(editor.view, "coordsAtPos").mockReturnValue({ top: 300, bottom: 320, left: 10, right: 10 });
  suggestedBy(editor, ["Ben", (edit) => edit.insert(8, schema.text(" soon"))]);
  caretAfter(editor, "so");
  pointer.isCoarse = false;
  return Number(editor.element.querySelector<HTMLElement>("[role=dialog][aria-label=Suggestion]")?.style.top.replace("px", ""));
};

test("[DOC-69] [DOC-76] the card stands above the caret, and below it on a phone, where a finger would hide it", () => {
  expect([cardTopWith(false) < 300, cardTopWith(true) > 320]).toStrictEqual([true, true]);
});

test("[DOC-69] Escape in the card gives the caret back to the document", () => {
  const editor = editingMarkdown("We ship");
  suggestedBy(editor, ["Ben", (edit) => edit.insert(8, schema.text(" soon"))]);
  caretAfter(editor, "so");
  const accept = [...editor.element.querySelectorAll<HTMLButtonElement>("[role=dialog][aria-label=Suggestion] button")].find(({ textContent }) => textContent === "Accept");
  accept?.focus();
  accept?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

  expect(document.activeElement).toBe(editor.view.dom);
});
