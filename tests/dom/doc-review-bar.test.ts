import { schema } from "@agentpages/prose";
import { expect, test } from "vitest";
import { editing, type Editor, mounted, reset } from "../support/doc-editor.ts";
import { suggestedBy, suggestedByAgent } from "../support/suggesting.ts";

const ANN = { get: () => Promise.resolve({ ok: true as const, value: { id: "v1", name: "Ann" } }) };

const barIn = ({ element }: Editor): HTMLElement => {
  const bar = element.querySelector<HTMLElement>("[role=toolbar][aria-label=Review]");
  if (bar === null) throw new Error("No bar");
  return bar;
};

/** The buttons of the bar that are shown: their words, type and title. */
const buttonsOf = (bar: HTMLElement): string[][] =>
  [...bar.querySelectorAll<HTMLButtonElement>("button")].filter((button) => button.closest("[hidden]") === null).map(({ textContent, type, title }) => [textContent, type, title]);

const countOf = (editor: Editor): string | null | undefined => barIn(editor).querySelector("[aria-live]")?.textContent;

test("[DOC-67] a person who can suggest sees the bar with the button that turns suggesting on", () => {
  const bar = barIn(editing(["We ship"], { identity: ANN }));

  expect([bar.hidden, bar.className, buttonsOf(bar)]).toStrictEqual([false, "review", [["Suggesting", "button", "Your edits become suggestions that others accept or reject"]]]);
});

test("[DOC-67] a host that cannot say who the person is offers no suggesting, and shows no bar while nothing is suggested", () => {
  const bar = barIn(editing(["We ship"]));

  expect([bar.hidden, buttonsOf(bar)]).toStrictEqual([true, []]);
});

test("[DOC-67] a person who may only read sees no bar, even where they could suggest", () => {
  const editor = mounted("read", { identity: ANN });
  reset(editor);

  expect(barIn(editor).hidden).toBe(true);
});

test("[DOC-67] [DOC-69] the bar counts the suggestions, one or more", () => {
  const editor = editing(["We ship"]);
  suggestedBy(editor, ["Ben", (edit) => edit.insert(8, schema.text(" soon"))]);
  const one = countOf(editor);
  suggestedByAgent(editor, (edit) => edit.insert(1, schema.text("So ")));

  expect([one, countOf(editor)]).toStrictEqual(["1 suggestion", "2 suggestions"]);
});
