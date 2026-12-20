import { TextSelection } from "prosemirror-state";
import { expect, test, vi } from "vitest";
import { writeEdit } from "../support/body.ts";
import { cardButtons, cardSays, soonByBen } from "../support/card.ts";
import { caretAfter, posOf } from "../support/doc-caret.ts";
import { others } from "../support/doc-editor.ts";
import { editingMarkdown } from "../support/doc-tables.ts";
import { pointer } from "../support/screen.ts";
import { docOf } from "../support/suggested.ts";
import { suggestedBy, suggestedByAgent } from "../support/suggesting.ts";

/** Where the card at a suggestion stands, with the caret 300 down the screen, on a screen with a mouse or a phone's. */
const cardTopWith = (isCoarse: boolean): number => {
  const editor = soonByBen();
  vi.spyOn(editor.view, "coordsAtPos").mockReturnValue({ top: 300, bottom: 320, left: 10, right: 10 });
  pointer.isCoarse = isCoarse;
  caretAfter(editor, "soo");
  pointer.isCoarse = false;
  return Number(editor.element.querySelector<HTMLElement>("[role=dialog][aria-label=Suggestion]")?.style.top.replace("px", ""));
};

test("[DOC-69] [DOC-76] the card stands above the caret, and below it on a phone, where a finger would hide it", () => {
  expect([cardTopWith(false) < 300, cardTopWith(true) > 320]).toStrictEqual([true, true]);
});

test("[DOC-69] [DOC-68] the card of a block the agent suggested to move says so, and lets a person decide on it", () => {
  const editor = editingMarkdown("Plan\n\nLater");
  suggestedByAgent(editor, (edit) => {
    const later = edit.doc.child(1);
    return edit.delete(edit.doc.child(0).nodeSize, edit.doc.content.size).insert(0, later);
  });
  caretAfter(editor, "Pl");

  expect([cardSays(), cardButtons(editor)]).toStrictEqual(["Agent suggested to move this", ["Accept", "Reject"]]);
});

test("[DOC-69] [DOC-68] the card of a block that someone suggested two settings of names both", () => {
  const editor = editingMarkdown("Plan");
  suggestedBy(editor, ["Ben", (edit) => edit.setNodeAttribute(0, "align", "right").setNodeAttribute(0, "depth", 1)]);
  caretAfter(editor, "Pl");

  expect(cardSays()).toBe("Ben suggested align “right”, depth 1");
});

test("[DOC-69] [DOC-68] a person who decides from the card is back in the document, and the card shows only at a caret in the document", () => {
  const editor = soonByBen();
  const { view } = editor;
  const from = posOf(editor, "soon");
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, from + 2)));
  const onRange = cardSays();
  caretAfter(editor, "so");
  view.dom.blur();
  view.dispatch(view.state.tr);
  const away = cardSays();
  caretAfter(editor, "so");
  editor.element.querySelector<HTMLButtonElement>("[role=dialog][aria-label=Suggestion] button")?.click();

  expect([onRange, away, document.activeElement === view.dom, view.state.doc.textContent]).toStrictEqual([null, null, true, "We ship soon"]);
});

test("[DOC-68] [DOC-69] a decision from the card on a suggestion that was withdrawn meanwhile changes nothing", () => {
  const editor = soonByBen();
  const accept = editor.element.querySelector<HTMLButtonElement>("[role=dialog][aria-label=Suggestion] button");
  accept?.focus();
  others(editor, (body) => { writeEdit(body, docOf(body).delete(8, 13)); });
  accept?.click();

  expect([editor.view.state.doc.textContent, document.activeElement === editor.view.dom]).toStrictEqual(["We ship", true]);
});
