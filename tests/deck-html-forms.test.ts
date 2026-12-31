import { readWords, wordsModel, writeWords, wordsOn, type SlideElement, type WordsForm } from "@agentpages/deck";
import { expect, test } from "vitest";
import { asking } from "./support/deck-live.ts";
import { docFrom, doneBy, kept, refusalOf, save, worked } from "./support/prose-live.ts";
import { AGENT } from "./support/prose.ts";
import { seeded } from "./support/random.ts";

const CELL = { header: false, classes: [], style: {}, words: [] };

const NOT_WORDS: [what: string, edit: unknown][] = [
  ["a script that is neither super nor sub", { words: [{ text: "a", script: "middle" }] }],
  ["a link that is no text", { words: [{ text: "a", href: 1 }] }],
  ["a flag that is false", { words: [{ text: "a", bold: false }] }],
  ["a run that is null", { words: [null] }],
  ["a run whose text is a list", { words: [{ text: ["a"] }] }],
  ["a look that is no record", { words: [{ text: "a", look: 5 }] }],
  ["a look that no text has", { words: [{ text: "a", look: { float: "left" } }] }],
  ["an item whose depth is a text", { items: [{ depth: "3", ordered: false, words: [] }] }],
  ["an item whose depth is below 0", { items: [{ depth: -1, ordered: false, words: [] }] }],
  ["an item that is ordered by a text", { items: [{ depth: 0, ordered: "yes", words: [] }] }],
  ["a cell whose header is a text", { rows: [[{ ...CELL, header: "no" }]] }],
  ["a cell that spans a text", { rows: [[{ ...CELL, colspan: "2" }]] }],
  ["a cell that spans no column", { rows: [[{ ...CELL, rowspan: 0 }]] }],
  ["a class that is a list", { rows: [[{ ...CELL, classes: [["a"]] }]] }],
  ["a row with one cell that is none", { rows: [[CELL, { ...CELL, style: { float: "left" } }]] }],
  ["notes that are a text", { notes: "a" }],
];

test.for(NOT_WORDS)("[DECK-102] [DECK-103] %s is nothing an element can say", ([, edit]) => {
  expect(refusalOf(wordsModel.edit(kept(), asking(edit)))).toStrictEqual({ error: "InvalidParams", message: "This is nothing that an element can say in words." });
});

test("[DECK-102] a merge brings a cell with classes", () => {
  const form: WordsForm = { rows: [[{ ...CELL, classes: ["a", "b"], words: [{ text: "x" }] }]] };
  const document = kept();
  save(document, worked(wordsModel.merge(document, { update: doneBy(document, (_text, yjs) => { writeWords(yjs, { form, random: seeded(1) }); }), by: AGENT })));
  const elements: SlideElement[] = [{ id: "a", kind: "text", classes: [], style: {}, attributes: { tag: "table" }, children: [] }];

  expect(wordsOn({ words: new Map([["a", readWords(docFrom(wordsModel.state(document)))]]), data: new Map() }, { id: "a", elements }).contents.get("a")).toStrictEqual(form);
});
