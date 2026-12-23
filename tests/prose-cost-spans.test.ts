import { proposed, schema } from "@agentpages/prose";
import type { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import { writeEdit } from "./support/body.ts";
import { type Kept, personAt, writtenAs } from "./support/prose-live.ts";
import { counting } from "./support/prose.ts";
import { stepsOf } from "./support/steps.ts";
import { ANN, docOf } from "./support/suggested.ts";
import { commentedOn } from "./support/threads.ts";

type Change = (edit: Transform) => Transform;

const documentOf = (blocks: number): Kept => writtenAs(Array.from({ length: blocks }, (_, at) => `Paragraph ${String(at)} with some words.`).join("\n\n"));

/** The steps of an editor's change of the fourth block of a document. */
const stepsOfChange = (document: Kept, change: Change): number => {
  const { text } = personAt(document, ANN);
  const edit = change(docOf(text));
  return stepsOf(() => { writeEdit(text, edit); });
};

/** What a change of the fourth block of a document of so many blocks costs more when that block has a thread. */
const threadCostIn = (blocks: number, change: Change): number => {
  const commented = documentOf(blocks);
  commentedOn(commented, ["t1", { find: "Paragraph 3 " }]);
  return stepsOfChange(commented, change) - stepsOfChange(documentOf(blocks), change);
};

const AT = 3 * 30 + 4;

test.each<[string, Change]>([
  ["a letter typed among commented words", (edit) => edit.insert(AT, schema.text("x"))],
  ["a suggestion of what that block becomes", (edit) => proposed(edit.setNodeAttribute(AT - 4, "kind", "heading"), { by: { s: "sugg1", ...ANN }, random: counting() }).edit],
])("[LIVE-3] what a thread adds to the cost of %s is no more in a document of 1,000 blocks than in one of 100", (_, change) => {
  expect(threadCostIn(1000, change) / threadCostIn(100, change)).toBeLessThan(1.5);
});
