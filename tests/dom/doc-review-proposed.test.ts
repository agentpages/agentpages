import { proposed } from "@agentpages/prose";
import { expect, test } from "vitest";
import { writeEdit } from "../support/body.ts";
import { click } from "../support/doc-caret.ts";
import { editing, others } from "../support/doc-editor.ts";
import { counting } from "../support/prose.ts";
import { docOf, type Edit } from "../support/suggested.ts";
import { suggestedBy, suggesting } from "../support/suggesting.ts";
import { settled } from "../support/worked-in.ts";

test("[DOC-67] a table that another person suggests deleting is shown so, and plainly again once that is rejected", async () => {
  const editor = await suggesting("Before\n\n| a | b |\n|---|---|\n| c | d |");
  suggestedBy(editor, ["Ben", (edit) => edit.delete(edit.doc.child(0).nodeSize, edit.doc.content.size)]);
  await settled();
  const shown = editor.element.querySelector<HTMLElement>(".table")?.dataset.proposed;
  click(editor, "Reject all");
  await settled();

  expect([shown, editor.element.querySelector<HTMLElement>(".table")?.dataset.proposed]).toStrictEqual(["del", undefined]);
});

test("[DOC-67] a block that two people propose to change says both", () => {
  const editor = editing(["We ship", "Later"]);
  const suggest = ([s, id, change]: [string, string, Edit]): void => {
    others(editor, (body) => { writeEdit(body, proposed(change(docOf(body)), { by: { s, id, name: id }, random: counting() }).edit); });
  };
  suggest(["aaaaa", "v-ben", (edit) => edit.setNodeAttribute(0, "align", "center")]);
  suggest(["bbbbb", "v-cy", (edit) => edit.delete(0, edit.doc.child(0).nodeSize)]);

  expect([...editor.element.querySelectorAll<HTMLElement>("[data-proposed]")].map(({ dataset }) => dataset.proposed)).toStrictEqual(["set del"]);
});
