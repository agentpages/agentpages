import { proposed } from "@agentpages/prose";
import { expect, test } from "vitest";
import { commentOnFirst, writeEdit } from "../support/body.ts";
import { click } from "../support/doc-caret.ts";
import { editing, type Editor, others } from "../support/doc-editor.ts";
import { fence } from "../support/markdown.ts";
import { counting } from "../support/prose.ts";
import { docOf, type Edit } from "../support/suggested.ts";
import { suggestedBy, suggesting } from "../support/suggesting.ts";
import { settled } from "../support/worked-in.ts";

/** What is proposed of each block, row and cell that is shown. */
const proposedIn = ({ element }: Editor): unknown[] => [...element.querySelectorAll<HTMLElement>("[data-proposed]")].map(({ dataset }) => dataset.proposed);

test.each([
  ["a table", "| a | b |\n|---|---|\n| c | d |"],
  ["a formula", fence("latex", "x^2")],
])("[DOC-67] %s that another person suggests deleting is shown so, and plainly again once that is rejected", async (...[, markdown]) => {
  const editor = await suggesting(`Before\n\n${markdown}`);
  suggestedBy(editor, ["Ben", (edit) => edit.delete(edit.doc.child(0).nodeSize, edit.doc.content.size)]);
  await settled();
  const shown = editor.element.querySelector<HTMLElement>(".ProseMirror > :last-child")?.dataset.proposed;
  click(editor, "Reject all");
  await settled();

  expect([shown, proposedIn(editor)]).toStrictEqual(["del", []]);
});

test("[DOC-67] a block that two people propose to change says both, and not the thread on it", () => {
  const editor = editing(["We ship", "Later"]);
  const suggest = ([s, id, change]: [string, string, Edit]): void => {
    others(editor, (body) => { writeEdit(body, proposed(change(docOf(body)), { by: { s, id, name: id }, random: counting() }).edit); });
  };
  suggest(["aaaaa", "v-ben", (edit) => edit.setNodeAttribute(0, "align", "center")]);
  suggest(["bbbbb", "v-cy", (edit) => edit.delete(0, edit.doc.child(0).nodeSize)]);
  others(editor, (body) => { commentOnFirst(body, "t1"); });

  expect(proposedIn(editor)).toStrictEqual(["set del"]);
});
