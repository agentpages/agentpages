import { schema } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { expect, test } from "vitest";
import { containing, docFrom, done, refused, sampleTableDoc as tableDoc, textOf } from "./support/prose.ts";

const tableId = (doc: Node): string => String(doc.child(1).attrs.id);

const textsOf = (doc: Node): string[] => doc.children.map((node) => node.textContent);

const blocksDoc = (...texts: string[]): Node =>
  schema.node(
    "doc",
    null,
    texts.map((text, index) => schema.nodes.textblock.create({ id: `a${String(index)}` }, text === "" ? [] : [schema.text(text)])),
  );

test("[PROSE-5] replacing words with markdown footnotes keeps trailing space and rejects non-inline in cells", () => {
  const withNote = done(docFrom("hello world"), {
    op: "replace",
    target: { find: "hello" },
    content: { markdown: "hi[^ab] \n[^ab]: note\n  more" },
  });
  expect(withNote.doc.child(0).textContent).toBe("hi\uFFFC  world");
  expect(withNote.doc.child(1).textContent).toBe("note more");

  expect(refused(tableDoc(), { op: "replace", target: { find: "Ann" }, content: { markdown: "# Heading" } })).toMatchObject({
    code: "wrong_target",
    message: containing("paragraphs and lists"),
  });
});

test("[PROSE-5] heading slug links match mixed-case headings", () => {
  const result = done(docFrom("# ! Big Plan !\n\nSee more"), {
    op: "replace",
    target: { find: "more" },
    content: { markdown: "[here](#big-plan)" },
  });
  expect(result.notices).toEqual([]);
  expect(textOf(result.doc, { kind: "document" })).toContain("[here](#a0)");
});

test("[DOC-26] replacing between paragraph and colored table handles identity and losses", () => {
  const toTable = done(docFrom("hello"), {
    op: "replace",
    target: { blocks: ["a0"] },
    content: { markdown: "| A |\n|---|\n| 1 |" },
    force: true,
  });
  expect(toTable.doc.child(0).type.name).toBe("table");

  const colored = done(tableDoc(), { op: "set", target: { blocks: ["a1"], row: 2, col: 1 }, color: "yellow" }).doc;
  const toPara = done(colored, { op: "replace", target: { blocks: ["a1"] }, content: { markdown: "Plain" }, force: true });
  expect(toPara.notices).toEqual([]);
  expect(toPara.doc.child(1).textContent).toBe("Plain");
});

test("[PROSE-5] replacing words with markdown without footnotes emits one step", () => {
  const result = done(docFrom("hello world"), { op: "replace", target: { find: "hello" }, content: { markdown: "**hi**" } });
  expect(result.transform.steps).toHaveLength(1);
});

test("[PROSE-5] moving a block beside itself or into a table is refused with a clear message", () => {
  const self = refused(docFrom("a\n\nb"), { op: "move", target: { blocks: ["a0"] }, at: { blocks: ["a0"] }, side: "after" });
  expect(self.code).toBe("wrong_target");
  expect(self.message).toContain("themselves");

  const doc = tableDoc();
  const byRow = refused(doc, { op: "move", target: { blocks: ["a0"] }, at: { blocks: [tableId(doc)], row: 1 }, side: "after" });
  expect(byRow.code).toBe("wrong_target");
  expect(byRow.message).toContain("Blocks cannot go into a table");

  const byCol = refused(doc, { op: "move", target: { blocks: ["a0"] }, at: { blocks: [tableId(doc)], col: 1 }, side: "after" });
  expect(byCol.code).toBe("wrong_target");
  expect(byCol.message).toContain("Blocks cannot go into a table");
});

test("[PROSE-5] in-place depth moves restyle without splicing and non-contiguous moves still relocate", () => {
  const fromSide = done(
    docFrom("- a\n\nb"),
    { op: "move", target: { blocks: ["a1"] }, at: { blocks: ["a0"] }, side: "start" },
    { op: "format", target: { blocks: ["a1"] }, bold: true },
  );
  expect(fromSide.notices).toEqual([]);
  expect(fromSide.doc.child(1).attrs.depth).toBe(1);

  const toSide = done(
    docFrom("- a\n\n  b\n\nc"),
    { op: "move", target: { blocks: ["a1"] }, at: { blocks: ["a2"] }, side: "before" },
    { op: "format", target: { blocks: ["a1"] }, bold: true },
  );
  expect(toSide.notices).toEqual([]);
  expect(toSide.doc.child(1).attrs.depth).toBe(0);

  const apart = done(docFrom("a\n\nb\n\nc\n\nd"), { op: "move", target: { blocks: ["a1", "a3"] }, at: { blocks: ["a0"] }, side: "after" });
  expect(textsOf(apart.doc)).toEqual(["a", "b", "d", "c"]);
});

test("[DOC-35] inserting a non-cell block beside words in a cell is refused", () => {
  const bad = refused(tableDoc(), { op: "insert", at: { find: "Bob" }, side: "after", content: { markdown: "# Heading" } });
  expect(bad.code).toBe("wrong_target");
  expect(bad.message).toContain("paragraphs and lists");
});

test("[PROSE-5] splitting checks trailing text, reach overlap, and empty notices", () => {
  const one = done(docFrom("first\n\nhello x"), { op: "split", target: { find: "hello" } });
  expect(textsOf(one.doc)).toEqual(["first", "hello", "x"]);
  expect(one.notices).toEqual([]);

  expect(refused(blocksDoc("hello   "), { op: "split", target: { find: "hello" } }).code).toBe("wrong_target");

  expect(refused(docFrom("hello world"), { op: "split", target: { find: "hello" } }, { op: "format", target: { blocks: ["a0"] }, bold: true }).code).toBe("overlap");
});

test("[PROSE-5] joining handles spaces, empty blocks, non-adjacent refusal, and overlap", () => {
  const joinedMid = done(blocksDoc("hello", "", "world"), { op: "join", target: { blocks: ["a0", "a1", "a2"] } });
  expect(joinedMid.doc.child(0).textContent).toBe("hello world");
  expect(joinedMid.notices).toEqual([]);

  expect(done(blocksDoc("", "", "world"), { op: "join", target: { blocks: ["a0", "a1", "a2"] } }).doc.child(0).textContent).toBe("world");
  expect(done(blocksDoc("hello ", "world"), { op: "join", target: { blocks: ["a0", "a1"] } }).doc.child(0).textContent).toBe("hello world");
  expect(done(blocksDoc("hello", " world"), { op: "join", target: { blocks: ["a0", "a1"] } }).doc.child(0).textContent).toBe("hello world");

  const apart = refused(docFrom("a\n\nb\n\nc"), { op: "join", target: { blocks: ["a0", "a2"] } });
  expect(apart.code).toBe("blocks_apart");
  expect(apart.message).toContain("follow each other");

  const clash = refused(
    docFrom("a\n\nb"),
    { op: "join", target: { blocks: ["a0", "a1"] } },
    { op: "format", target: { blocks: ["a0"] }, bold: true },
  );
  expect(clash.code).toBe("overlap");
});

test("[PROSE-5] formatting and setting check reach bounds, bad links, and empty notices", () => {
  const adjacent = done(
    docFrom("alpha\n\nbeta"),
    { op: "format", target: { blocks: ["a0"] }, bold: true },
    { op: "replace", target: { blocks: ["a1"] }, content: { markdown: "gamma" }, force: true },
  );
  expect(adjacent.notices).toEqual([]);

  expect(
    done(
      docFrom("alpha\n\nbeta"),
      { op: "replace", target: { blocks: ["a0"] }, content: { markdown: "gamma" }, force: true },
      { op: "format", target: { blocks: ["a1"] }, bold: true },
    ).notices,
  ).toEqual([]);

  expect(
    refused(docFrom("alpha"), { op: "format", target: { blocks: ["a0"] }, bold: true }, { op: "delete", target: { blocks: ["a0"] }, force: true }).code,
  ).toBe("overlap");

  const badLink = refused(docFrom("alpha"), { op: "format", target: { blocks: ["a0"] }, link: "javascript:alert(1)" });
  expect(badLink.code).toBe("bad_link");
  expect(badLink.message).toContain("https://");

  expect(
    refused(docFrom("alpha"), { op: "set", target: { blocks: ["a0"] }, align: "center" }, { op: "delete", target: { blocks: ["a0"] }, force: true }).code,
  ).toBe("overlap");

  expect(done(docFrom("alpha"), { op: "set", target: { blocks: ["a0"] }, align: "center" }).notices).toEqual([]);
  expect(done(docFrom("alpha"), { op: "set", target: { root: true }, font: "serif" }).notices).toEqual([]);
});

test("[PROSE-5] outline shows toggles, footnotes, and tables of contents", () => {
  const doc = docFrom("<details>\n<summary>More</summary>\n</details>\n\nText[^1]\n\n::toc\n\n[^1]: Note");
  const outline = textOf(doc, { kind: "outline" });
  expect(outline).toContain("<details> More");
  expect(outline).toContain("::toc");
  expect(outline).toMatch(/\[\^a\d+\]: Note/u);
});

test("[DOC-33] reads a table whose columns are all covered by horizontal merges", () => {
  const base = done(docFrom("| A | B |\n|---|---|\n| C | D |"), { op: "insert", at: { root: true }, side: "end", content: { text: "" } }).doc;
  const id = String(base.child(0).attrs.id);
  const merged = done(
    base,
    { op: "set", target: { blocks: [id], row: 1, col: 1 }, colspan: 2 },
    { op: "set", target: { blocks: [id], row: 2, col: 1 }, colspan: 2 },
  ).doc;
  const text = textOf(merged, { kind: "document" });
  expect(text).toContain("(row 1 col 1: colspan=2)");
  expect(text).toContain("(row 2 col 1: colspan=2)");
  expect(text).not.toContain("undefined");

  const oneMerged = done(base, { op: "set", target: { blocks: [id], row: 1, col: 1 }, colspan: 2, align: "right" }).doc;
  expect(textOf(oneMerged, { kind: "document" })).not.toContain("row 2 col 1: align=left");

  const multiFirst = docFrom("| A<br>- B | C |\n|---|---|\n| 1 | 2 |");
  expect(textOf(multiFirst, { kind: "outline" })).toContain("| A B | C | (2 rows)");
});

test("[PROSE-5] inserting footnotes and deleting all words in a cell behave cleanly", () => {
  const mixedNote = done(docFrom("hi"), { op: "insert", at: { blocks: ["a0"] }, side: "end", content: { markdown: "more[^1]\n\n[^1]: note" } });
  expect(mixedNote.doc.childCount).toBe(3);

  const bareNote = done(docFrom("hi"), { op: "insert", at: { blocks: ["a0"] }, side: "end", content: { markdown: "[^1]\n\n[^1]: note" } });
  expect(bareNote.doc.childCount).toBe(2);
  expect(bareNote.doc.child(0).textContent).toBe("hi\uFFFC");

  const afterEmpty = done(blocksDoc(""), { op: "insert", at: { blocks: ["a0"] }, side: "after", content: { markdown: "hello" } });
  expect(textsOf(afterEmpty.doc)).toEqual(["", "hello"]);

  const doc = tableDoc();
  const cellBefore = String(doc.child(1).child(1).child(1).child(0).attrs.id);
  const cleared = done(doc, { op: "delete", target: { find: "Ann" }, force: true }).doc;
  expect(String(cleared.child(1).child(1).child(1).child(0).attrs.id)).toBe(cellBefore);
});
