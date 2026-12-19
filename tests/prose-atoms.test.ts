import { proseModel, runsIn, TEXT } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { docFrom, doneBy, editedIn, idAt, idsOf, type Kept, mergedInto, merging, personAt, readText, refusalOf, writtenAs } from "./support/prose-live.ts";

/** The lines of a document, without those of ids, and with the names that footnotes have in the Markdown they were written as. */
const linesOf = (document: Kept): string[] => {
  const notes = new Map(idsOf(document).map((id, at) => [id, `n${String(at)}`]));
  return readText(document)
    .split("\n")
    .filter((line) => line !== "" && !line.startsWith("@"))
    .map((line) => line.replaceAll(/\[\^(\w+)\]/gu, (...[, id]) => `[${notes.get(String(id)) ?? "?"}]`));
};

const numbersIn = (document: Kept): string[] => [...readText(document).matchAll(/\[\^\w+\](?!:)/gu)].map(([number]) => number);

const NOTED = "one[^a] two\n\nthree\n\n[^a]: why";

test.each<[string, object]>([
  ["a kind that is none", { kind: "mood", note: "a" }],
  ["no kind", { note: "a" }],
  ["the kind of a block", { kind: "divider" }],
  ["a field missing", { kind: "footnote" }],
  ["a field more", { kind: "footnote", note: "a", size: 2 }],
  ["a field that is not valid", { kind: "footnote", note: 3 }],
  ["a list", [1]],
])("[PROSE-12] an atom with %s is refused", (...[, atom]) => {
  const document = writtenAs("one");

  expect(refusalOf(merging(document, doneBy(document, (text) => { text.insertEmbed(1, atom); })))).toMatchObject({ error: "InvalidParams" });
});

/** Puts an atom among the letters of a text whose content is what no editor can write. */
const strangeAtom =
  (embed: unknown) =>
  (text: Y.Text, yjs: Y.Doc): void => {
    text.insertEmbed(1, { kind: "footnote", note: "a" });
    Object.assign(Y.getItem(yjs.store, idAt(text, 1)).content, { embed });
  };

test.each([null, 7, "footnote"])("[PROSE-12] an atom that is %j and no object is refused", (embed) => {
  const document = writtenAs("one");

  expect(refusalOf(merging(document, doneBy(document, strangeAtom(embed))))).toStrictEqual({ error: "InvalidParams", message: "The update is not one of a document: A document has no atom undefined." });
});

test("[PROSE-12] the number of a footnote is one place of the text, an object that names the note", () => {
  const document = writtenAs(NOTED);
  const note = idsOf(document)[2];

  expect(runsIn(docFrom(proseModel.state(document)).getText(TEXT))[0]?.ops).toStrictEqual(["one", { kind: "footnote", note }, " two"].map((insert) => ({ insert, attributes: undefined, spans: [] })));
  expect(linesOf(document)).toStrictEqual(["one[n2] two", "three", "[n2]: why"]);
});

test("[PROSE-12] words typed beside the number of a footnote stay words, whoever takes the number away meanwhile", () => {
  const document = writtenAs(NOTED);
  const before = doneBy(document, (text) => { text.insert(3, "x"); });
  const gone = doneBy(document, (text) => { text.delete(3, 1); });
  const after = doneBy(document, (text) => { text.insert(4, "x"); });
  [before, gone, after].forEach((update) => { mergedInto(document, update); });

  expect(linesOf(document)[0]).toBe("onexx two");
});

test("[PROSE-33] [PROSE-19] the number of a footnote moves with its block, and is there once when a person brings it back meanwhile", () => {
  const document = writtenAs(NOTED);
  const person = personAt(document);
  person.text.delete(3, 1);
  person.history.undo();
  const [first = "", second = ""] = idsOf(document);
  editedIn(document, { op: "move", target: { blocks: [first] }, at: { blocks: [second] }, side: "after" });
  person.save();

  expect(numbersIn(document)).toHaveLength(1);
  expect(readText(document).match(/one|two/gu)).toHaveLength(2);
});

test("[PROSE-15] an agent that puts one footnote in the place of another changes no letter around it", () => {
  const document = writtenAs("one[^a] two[^b]\n\n[^a]: why\n\n[^b]: how");
  const [first = "", why = "", how = ""] = idsOf(document);
  const typed = doneBy(document, (text) => { text.insert(2, "x"); });
  editedIn(document, { op: "replace", target: { blocks: [first] }, content: { markdown: `one[^${how}] two[^${why}]` }, force: true });
  mergedInto(document, typed);

  expect(linesOf(document)).toStrictEqual(["onxe[n2] two[n1]", "[n1]: why", "[n2]: how"]);
});

test.each([
  ["first", 1],
  ["last", 0],
])("[PROSE-15] [PROSE-19] an agent that takes away the %s of two footnotes leaves the other what it was, so it is there once when a person brings it back meanwhile", (...[, staying]) => {
  const document = writtenAs("one[^a][^b] two\n\n[^a]: why\n\n[^b]: how");
  const [first = ""] = idsOf(document);
  const [stays] = numbersIn(document).slice(staying);
  const person = personAt(document);
  person.text.delete(3, 2);
  person.history.undo();
  editedIn(document, { op: "replace", target: { blocks: [first] }, content: { markdown: `one${String(stays)} two` }, force: true });
  person.save();

  expect(numbersIn(document).filter((number) => number === stays)).toHaveLength(1);
});

test("[PROSE-15] a letter that Unicode gives no meaning takes the place of a footnote as any other does", () => {
  const document = writtenAs(NOTED);
  editedIn(document, { op: "replace", target: { blocks: idsOf(document).slice(0, 1) }, content: { markdown: "one\u{E000} two" }, force: true });

  expect(linesOf(document)[0]).toBe("one\u{E000} two");
});

test("[PROSE-12] the number of a footnote has the marks of the words around it, in whatever order they came", () => {
  const document = writtenAs(NOTED);
  mergedInto(document, doneBy(document, (text) => { text.format(0, 8, { highlight: { color: "green" } }); }));
  mergedInto(document, doneBy(document, (text) => { text.format(0, 8, { bold: {} }); }));

  expect(linesOf(document)[0]).toBe('<mark color="green">**one[n2] two**</mark>');
});
