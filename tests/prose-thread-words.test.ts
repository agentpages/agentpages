import { commented, schema, wholeRead } from "@agentpages/prose";
import { expect, test } from "vitest";
import { commentedOn, threadsOf } from "./support/live-threads.ts";
import { NAMES } from "./support/prose.ts";
import { editedIn, idsOf, writtenAs } from "./support/prose-live.ts";

test("[PROSE-41] [PROSE-35] the words of a thread on a cell are all its blocks and the names of its chips, and words split in two blocks are both", () => {
  const document = writtenAs("one two\n\n| a | b |\n|---|---|\n| c | d |");
  const [, table = ""] = idsOf(document);
  editedIn(document, { op: "replace", target: { blocks: [table], row: 2, col: 2 }, content: { markdown: "d :mention[Ann]{id=ann}\n\ndd" }, force: true });

  expect(commentedOn(document, ["t1", { blocks: [table], row: 2, col: 2 }])).toStrictEqual({ quote: "d Ann dd" });
  commentedOn(document, ["t2", { find: "one two" }]);
  editedIn(document, { op: "split", target: { find: "one " } });
  expect(threadsOf(document)).toStrictEqual({ t1: "d Ann dd", t2: "one … two" });
});

test("[PROSE-41] a block keeps the threads on it when another begins on it", () => {
  const document = writtenAs("only");
  const [only = ""] = idsOf(document);
  commentedOn(document, ["t1", { blocks: [only] }]);
  commentedOn(document, ["t2", { blocks: [only] }]);

  expect(threadsOf(document)).toStrictEqual({ t1: "only", t2: "only" });
});

test("[COMMON-7] [COMMENTS-17] the quote of a thread is its first 1024 letters", () => {
  const words = "é".repeat(1100);

  expect(commentedOn(writtenAs(words), ["t1", { find: words }])).toStrictEqual({ quote: "é".repeat(1024) });
});

const CHART = JSON.stringify({ mark: "bar", x: "a", y: ["b"], title: "Sales" });

test("[PROSE-41] a picture has its caption as its words, or without one its alt, and a chart its title, but other code and words their letters", () => {
  const blocks = [
    schema.nodes.picture.create({ id: "pic01", file: "f0001", caption: "A cat", alt: "Cat" }),
    schema.nodes.picture.create({ id: "pic02", file: "f0001", caption: " ", alt: "Dog" }),
    schema.nodes.textblock.create({ id: "chart", kind: "code", language: "chart" }, schema.text(`${CHART}\n\na,b\nx,1`)),
    schema.nodes.textblock.create({ id: "json1", kind: "code", language: "json" }, schema.text(CHART)),
    schema.nodes.textblock.create({ id: "words", language: "chart" }, schema.text(CHART)),
  ];

  expect(blocks.map((block) => wholeRead(block, NAMES))).toStrictEqual(["A cat", "Dog", "Sales", CHART, CHART]);
});

test("[COMMENTS-17] [PROSE-6] a thread on letters that are only space is refused as a target that is not there", () => {
  const doc = schema.node("doc", null, [schema.nodes.textblock.create({ id: "a0" }, schema.text("a   b"))]);

  expect(() => commented(doc, { thread: "t1", on: { from: 2, to: 5 }, names: NAMES })).toThrow(expect.objectContaining({ refusal: { error: "InvalidParams", code: "wrong_target", message: "A comment is on words: these letters are only space." } }));
  expect(commented(doc, { thread: "t1", on: { from: 1, to: 3 }, names: NAMES }).quote).toBe("a ");
});
