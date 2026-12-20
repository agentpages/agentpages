import { commented, schema, settled, wholeRead } from "@agentpages/prose";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import { commentedOn, threadsOf } from "./support/threads.ts";
import { counting, docFrom, done, NAMES, withIds } from "./support/prose.ts";
import { Fragment, type Node, Slice } from "prosemirror-model";
import { editedIn, idsOf, linesOf, writtenAs } from "./support/prose-live.ts";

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

const CHART = `${JSON.stringify({ mark: "bar", x: "a", y: ["b"], title: "Sales" })}\n\na,b\nx,1`;

test("[PROSE-41] a picture has its caption as its words, or without one its alt, and a chart its title, but other code and words their letters", () => {
  const blocks = [
    schema.nodes.picture.create({ id: "pic01", file: "f0001", caption: "A cat", alt: "Cat" }),
    schema.nodes.picture.create({ id: "pic02", file: "f0001", caption: " ", alt: "Dog" }),
    schema.nodes.textblock.create({ id: "chart", kind: "code", language: "chart" }, schema.text(CHART)),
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

test("[PROSE-35] what is written in the place of a thread's last words and the words after them is not on it", () => {
  const document = writtenAs("one two three");
  commentedOn(document, ["t1", { find: "one two" }]);
  editedIn(document, { op: "replace", target: { find: "two three" }, content: { text: "2" } });

  expect(threadsOf(document)).toStrictEqual({ t1: "one " });
});

test("[PROSE-35] letters that stay where words are written anew as Markdown keep the thread on them", () => {
  const document = writtenAs("one two three");
  commentedOn(document, ["t1", { find: "two" }]);
  editedIn(document, { op: "replace", target: { find: "two three" }, content: { markdown: "**two** 3" } });

  expect(threadsOf(document)).toStrictEqual({ t1: "two" });
});

test("[PROSE-35] a block written anew keeps the threads on the words that stay, and on what is new among them", () => {
  const document = writtenAs("one two three");
  const [only = ""] = idsOf(document);
  commentedOn(document, ["t1", { find: "three" }]);
  commentedOn(document, ["t2", { find: "one two" }]);
  editedIn(document, { op: "replace", target: { blocks: [only] }, content: { markdown: "# 1 two three" }, force: true });

  expect(threadsOf(document)).toStrictEqual({ t2: "1 two", t1: "three" });
});

test("[PROSE-35] [PROSE-41] a copy of a commented block and its words is on no thread, in a document that has none too", () => {
  const thread = { thread: "t1" };
  const copied = schema.nodes.textblock.create({ id: "copy1", spans: [{ kind: "comment", fields: thread }] }, schema.text("cd", [schema.mark("comment", thread)]));
  const edit = new Transform(docFrom("ab")).insert(4, copied);
  settled(edit);

  expect(edit.doc.toJSON()).toStrictEqual(schema.node("doc", null, [docFrom("ab").child(0), schema.nodes.textblock.create({ id: "copy1" }, schema.text("cd"))]).toJSON());
});

test("[PROSE-35] [PROSE-18] what an agent writes in the place of all the words of a thread takes their style and not the thread", () => {
  const document = writtenAs("one **two** three");
  commentedOn(document, ["t1", { find: "two" }]);
  editedIn(document, { op: "replace", target: { find: "two" }, content: { text: "2" }, detach: ["t1"] });

  expect([threadsOf(document), linesOf(document)]).toStrictEqual([{}, ["one **2** three"]]);
});

const cellBlockAt = (doc: Node, words: string): number => {
  let at = 0;
  doc.descendants((node, pos) => {
    if (node.isTextblock && node.textContent === words) at = pos;
  });
  return at;
};

test("[PROSE-41] [PROSE-24] a block of a cell that is written anew keeps the threads on it", () => {
  const doc = withIds(docFrom("| a | b |\n|---|---|\n| c | one two |"), counting());
  const threaded = commented(doc, { thread: "t1", on: { pos: cellBlockAt(doc, "one two") }, names: NAMES }).transform.doc;
  const rewritten = done(threaded, { op: "replace", target: { blocks: ["a0"], row: 2, col: 2 }, content: { text: "one two three" }, force: true }).doc;

  expect(rewritten.nodeAt(cellBlockAt(rewritten, "one two three"))?.attrs.spans).toStrictEqual([{ kind: "comment", fields: { thread: "t1" } }]);
});

test("[PROSE-35] a block written anew keeps a thread on words that change in two places", () => {
  const document = writtenAs("one two three four");
  const [only = ""] = idsOf(document);
  commentedOn(document, ["t1", { find: "two three four" }]);
  editedIn(document, { op: "replace", target: { blocks: [only] }, content: { markdown: "one 2 three 4" }, force: true });

  expect(threadsOf(document)).toStrictEqual({ t1: "2 three 4" });
});

test("[PROSE-41] a block written anew as another kind keeps the threads on it and nothing else said of it", () => {
  const spans = [{ kind: "comment", fields: { thread: "t1" } }, { kind: "set", fields: { s: "s0001", by: "agent", name: null, to: { kind: "heading" } } }];
  const doc = schema.node("doc", null, [schema.nodes.textblock.create({ id: "a0", spans }, schema.text("words")), schema.nodes.textblock.create({ id: "a1" }, schema.text("after"))]);
  const rewritten = ["---", "new words"].map((markdown): unknown => done(doc, { op: "replace", target: { blocks: ["a0"] }, content: { markdown }, force: true }).doc.child(0).attrs.spans);

  expect(rewritten).toStrictEqual([[spans[0]], [spans[0]]]);
});

test("[PROSE-41] a footnote is no letter of the words a thread quotes", () => {
  const block = schema.nodes.textblock.create({ id: "a0" }, [schema.text("a"), schema.nodes.footnote.create({ note: "n" }), schema.text("b")]);

  expect(wholeRead(block, NAMES)).toBe("ab");
});

test("[PROSE-35] words of a thread pasted as two blocks in the middle of its words are on it in both blocks", () => {
  const thread = schema.marks.comment.create({ thread: "t1" });
  const doc = schema.node("doc", null, [schema.node("textblock", { id: "a0" }, schema.text("wxyz", [thread]))]);
  const pasted = [schema.node("textblock", { id: "b0" }, schema.text("q", [thread])), schema.node("textblock", { id: "b1" }, schema.text("r", [thread]))];
  const edit = new Transform(doc).replace(3, 3, new Slice(Fragment.from(pasted), 1, 1));
  settled(edit);

  expect(edit.doc.children.map((node) => node.content.content.map((letters) => `${letters.textContent} ${letters.marks.map(({ attrs }) => String(attrs.thread)).join()}`))).toStrictEqual([["wxq t1"], ["ryz t1"]]);
});
